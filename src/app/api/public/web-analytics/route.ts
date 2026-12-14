import { NextResponse } from "next/server";
import { db } from "@/lib/db";

const ALLOWED_ORIGINS = new Set([
  "https://ikalchukum.com",
  "https://www.ikalchukum.com",
  "https://rad-cannoli-c6b3b6.netlify.app",
  "http://localhost:4173",
  "http://127.0.0.1:4173",
]);

function getCorsHeaders(origin: string | null) {
  const allowOrigin = origin && ALLOWED_ORIGINS.has(origin) ? origin : "https://ikalchukum.com";
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function classifySource(referrerRaw?: string | null, utmSourceRaw?: string | null): string {
  const utm = (utmSourceRaw || "").trim().toLowerCase();
  if (utm) {
    if (utm.includes("insta") || utm === "ig") return "Instagram";
    if (utm.includes("face") || utm === "fb" || utm.includes("meta")) return "Facebook / Meta";
    if (utm.includes("google")) return "Google";
    if (utm.includes("whats") || utm === "wa") return "WhatsApp";
    if (utm.includes("youtube") || utm === "yt") return "YouTube";
    if (utm.includes("tiktok")) return "TikTok";
    return utm.slice(0, 40);
  }

  const ref = (referrerRaw || "").trim();
  if (!ref) return "Directo";

  try {
    const host = new URL(ref).hostname.toLowerCase().replace(/^www\./, "");
    if (!host || host === "ikalchukum.com" || host === "rad-cannoli-c6b3b6.netlify.app") {
      return "Directo";
    }
    if (host.includes("google.")) return "Google";
    if (host.includes("instagram.") || host === "l.instagram.com") return "Instagram";
    if (host.includes("facebook.") || host.includes("fb.com") || host === "l.facebook.com" || host === "lm.facebook.com") {
      return "Facebook";
    }
    if (host.includes("whatsapp.") || host === "wa.me") return "WhatsApp";
    if (host.includes("youtube.") || host === "youtu.be") return "YouTube";
    if (host.includes("tiktok.")) return "TikTok";
    if (host.includes("innocentia.tech")) return "Innocentia Tech";
    if (host.includes("bing.")) return "Bing";
    return host.slice(0, 60);
  } catch {
    return "Directo";
  }
}

function safeDecodeHeader(val: string | null): string | null {
  if (!val) return null;
  try {
    return decodeURIComponent(val).slice(0, 80);
  } catch {
    return val.slice(0, 80);
  }
}

const ALLOWED_EVENTS = new Set([
  "page_view",
  "color_select",
  "gallery_project_open",
  "whatsapp_click",
  "app_click",
  "form_submit",
  "region_switch",
  "calculator_estimate",
]);

export async function OPTIONS(request: Request) {
  const origin = request.headers.get("origin");
  return new NextResponse(null, { status: 204, headers: getCorsHeaders(origin) });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const corsHeaders = getCorsHeaders(origin);

  try {
    const text = await request.text();
    if (!text || text.length > 8000) {
      return NextResponse.json({ ok: false, error: "Payload inválido" }, { status: 400, headers: corsHeaders });
    }

    const body = JSON.parse(text) as Record<string, unknown>;
    const eventType = typeof body.eventType === "string" ? body.eventType.trim() : "";

    if (!ALLOWED_EVENTS.has(eventType)) {
      return NextResponse.json({ ok: false, error: "Evento no soportado" }, { status: 400, headers: corsHeaders });
    }

    const visitorId =
      typeof body.visitorId === "string" && body.visitorId.trim()
        ? body.visitorId.trim().slice(0, 80)
        : "anon";
    const sessionId =
      typeof body.sessionId === "string" && body.sessionId.trim()
        ? body.sessionId.trim().slice(0, 80)
        : visitorId;

    const page =
      typeof body.page === "string" && body.page.trim()
        ? body.page.trim().slice(0, 40)
        : "home";
    const region = body.region === "usa" ? "usa" : "mx";

    const deviceRaw = typeof body.device === "string" ? body.device.toLowerCase() : "desktop";
    const device = deviceRaw === "mobile" || deviceRaw === "tablet" ? deviceRaw : "desktop";

    const utmSource = typeof body.utmSource === "string" ? body.utmSource.trim().slice(0, 60) || null : null;
    const utmCampaign = typeof body.utmCampaign === "string" ? body.utmCampaign.trim().slice(0, 80) || null : null;
    const referrerRaw = typeof body.referrer === "string" ? body.referrer.trim().slice(0, 240) : null;
    const referrer = classifySource(referrerRaw, utmSource);

    const target =
      typeof body.target === "string" && body.target.trim()
        ? body.target.trim().slice(0, 140)
        : null;

    const metadata =
      body.metadata && typeof body.metadata === "object"
        ? JSON.stringify(body.metadata).slice(0, 1000)
        : null;

    // Geolocalización real proporcionada por Vercel Edge (sin guardar IP personal)
    const country = safeDecodeHeader(request.headers.get("x-vercel-ip-country"));
    const city = safeDecodeHeader(request.headers.get("x-vercel-ip-city"));

    await db.webAnalyticsEvent.create({
      data: {
        visitorId,
        sessionId,
        eventType,
        page,
        region,
        device,
        country,
        city,
        referrer,
        utmSource,
        utmCampaign,
        target,
        metadata,
      },
    });

    return NextResponse.json({ ok: true }, { status: 200, headers: corsHeaders });
  } catch (error) {
    console.error("Error recording web analytics:", error);
    return NextResponse.json({ ok: false }, { status: 500, headers: corsHeaders });
  }
}
