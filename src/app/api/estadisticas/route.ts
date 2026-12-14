import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { db } from "@/lib/db";

const COUNTRY_NAMES: Record<string, string> = {
  MX: "México",
  US: "Estados Unidos",
  CA: "Canadá",
  ES: "España",
  CO: "Colombia",
  AR: "Argentina",
  CL: "Chile",
  PE: "Perú",
  BR: "Brasil",
  FR: "Francia",
  DE: "Alemania",
  GB: "Reino Unido",
  IT: "Italia",
  CR: "Costa Rica",
  GT: "Guatemala",
  DO: "Rep. Dominicana",
};

const PAGE_LABELS: Record<string, string> = {
  home: "Inicio",
  galeria: "Galería",
  cotizador: "Cotizador",
  blog: "Blog y tutoriales",
  comunidad: "Archivo Vivo",
};

function getMeridaDateKey(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Mexico_City",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function getCountryLabel(code: string | null): string {
  if (!code) return "Sin ubicación";
  const upper = code.toUpperCase();
  return COUNTRY_NAMES[upper] || upper;
}

export async function GET(request: Request) {
  try {
    const cookieStore = await cookies();
    const userRole = cookieStore.get("user_role")?.value;

    if (userRole !== "ADMIN") {
      return NextResponse.json(
        { error: "No autorizado. Solo el Administrador puede consultar las estadísticas web." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const daysParam = parseInt(searchParams.get("days") || "30", 10);
    const days = [1, 7, 30, 90].includes(daysParam) ? daysParam : 30;

    const now = new Date();
    const since = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

    const events = await db.webAnalyticsEvent.findMany({
      where: { createdAt: { gte: since } },
      orderBy: { createdAt: "desc" },
      take: 15000,
    });

    const uniqueVisitors = new Set<string>();
    const uniqueSessions = new Set<string>();
    let totalPageViews = 0;
    let whatsappClicks = 0;
    let appClicks = 0;
    let formSubmits = 0;
    let calculatorUses = 0;

    const sectionCounts = new Map<string, number>();
    const toneCounts = new Map<string, number>();
    const projectCounts = new Map<string, number>();
    const sourceSessions = new Map<string, Set<string>>();
    const deviceSessions = new Map<string, Set<string>>();
    const regionSessions = new Map<string, Set<string>>();
    const locationSessions = new Map<string, Set<string>>();
    const dailyMap = new Map<string, { sessions: Set<string>; pageViews: number; whatsapp: number }>();

    // Inicializar serie diaria continua para el periodo seleccionado
    const chartDays = days === 1 ? 1 : Math.min(days, 30);
    for (let i = chartDays - 1; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      const key = getMeridaDateKey(d);
      if (!dailyMap.has(key)) {
        dailyMap.set(key, { sessions: new Set(), pageViews: 0, whatsapp: 0 });
      }
    }

    for (const ev of events) {
      uniqueVisitors.add(ev.visitorId);
      uniqueSessions.add(ev.sessionId);

      const dayKey = getMeridaDateKey(ev.createdAt);
      let bucket = dailyMap.get(dayKey);
      if (!bucket) {
        bucket = { sessions: new Set(), pageViews: 0, whatsapp: 0 };
        dailyMap.set(dayKey, bucket);
      }
      bucket.sessions.add(ev.sessionId);

      const sourceName = ev.referrer || "Directo";
      if (!sourceSessions.has(sourceName)) sourceSessions.set(sourceName, new Set());
      sourceSessions.get(sourceName)!.add(ev.sessionId);

      const deviceLabel =
        ev.device === "mobile" ? "Móvil" : ev.device === "tablet" ? "Tablet" : "Escritorio";
      if (!deviceSessions.has(deviceLabel)) deviceSessions.set(deviceLabel, new Set());
      deviceSessions.get(deviceLabel)!.add(ev.sessionId);

      const regionLabel = ev.region === "usa" ? "🇺🇸 USA (Inglés)" : "🇲🇽 México (Español)";
      if (!regionSessions.has(regionLabel)) regionSessions.set(regionLabel, new Set());
      regionSessions.get(regionLabel)!.add(ev.sessionId);

      const countryName = getCountryLabel(ev.country);
      const locLabel = ev.city ? `${ev.city}, ${countryName}` : countryName;
      if (!locationSessions.has(locLabel)) locationSessions.set(locLabel, new Set());
      locationSessions.get(locLabel)!.add(ev.sessionId);

      if (ev.eventType === "page_view") {
        totalPageViews += 1;
        bucket.pageViews += 1;
        const pageLabel = PAGE_LABELS[ev.page] || ev.page;
        sectionCounts.set(pageLabel, (sectionCounts.get(pageLabel) || 0) + 1);
      } else if (ev.eventType === "whatsapp_click") {
        whatsappClicks += 1;
        bucket.whatsapp += 1;
      } else if (ev.eventType === "app_click") {
        appClicks += 1;
      } else if (ev.eventType === "form_submit") {
        formSubmits += 1;
      } else if (ev.eventType === "calculator_estimate") {
        calculatorUses += 1;
      } else if (ev.eventType === "color_select" && ev.target) {
        toneCounts.set(ev.target, (toneCounts.get(ev.target) || 0) + 1);
      } else if (ev.eventType === "gallery_project_open" && ev.target) {
        projectCounts.set(ev.target, (projectCounts.get(ev.target) || 0) + 1);
      }
    }

    const toSortedList = (map: Map<string, number>, limit = 10) =>
      Array.from(map.entries())
        .map(([label, count]) => ({ label, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, limit);

    const toSortedSessions = (map: Map<string, Set<string>>, limit = 10) =>
      Array.from(map.entries())
        .map(([label, set]) => ({ label, count: set.size }))
        .sort((a, b) => b.count - a.count)
        .slice(0, limit);

    const dailySeries = Array.from(dailyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, data]) => ({
        date,
        sessions: data.sessions.size,
        pageViews: data.pageViews,
        whatsapp: data.whatsapp,
      }));

    const recentEvents = events.slice(0, 30).map((ev) => ({
      id: ev.id,
      eventType: ev.eventType,
      page: PAGE_LABELS[ev.page] || ev.page,
      region: ev.region,
      device: ev.device,
      location: ev.city
        ? `${ev.city}, ${getCountryLabel(ev.country)}`
        : getCountryLabel(ev.country),
      referrer: ev.referrer || "Directo",
      target: ev.target,
      createdAt: ev.createdAt.toISOString(),
    }));

    const totalSessionsCount = uniqueSessions.size;
    const whatsappRate =
      totalSessionsCount > 0 ? Number(((whatsappClicks / totalSessionsCount) * 100).toFixed(1)) : 0;

    return NextResponse.json({
      days,
      generatedAt: now.toISOString(),
      summary: {
        uniqueVisitors: uniqueVisitors.size,
        totalSessions: totalSessionsCount,
        totalPageViews,
        whatsappClicks,
        appClicks,
        formSubmits,
        calculatorUses,
        whatsappRate,
      },
      dailySeries,
      topSections: toSortedList(sectionCounts, 8),
      topTones: toSortedList(toneCounts, 9),
      topProjects: toSortedList(projectCounts, 8),
      sources: toSortedSessions(sourceSessions, 8),
      devices: toSortedSessions(deviceSessions, 4),
      regions: toSortedSessions(regionSessions, 4),
      locations: toSortedSessions(locationSessions, 10),
      recentEvents,
    });
  } catch (error) {
    console.error("Error fetching web analytics:", error);
    return NextResponse.json(
      { error: "No se pudieron cargar las estadísticas web." },
      { status: 500 }
    );
  }
}
