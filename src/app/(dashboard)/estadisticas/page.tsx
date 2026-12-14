"use client";

import { useEffect, useState, useCallback } from "react";

interface CountItem {
  label: string;
  count: number;
}

interface DailyPoint {
  date: string;
  sessions: number;
  pageViews: number;
  whatsapp: number;
}

interface RecentEventItem {
  id: string;
  eventType: string;
  page: string;
  region: string;
  device: string;
  location: string;
  referrer: string;
  target: string | null;
  createdAt: string;
}

interface AnalyticsResponse {
  days: number;
  generatedAt: string;
  summary: {
    uniqueVisitors: number;
    totalSessions: number;
    totalPageViews: number;
    whatsappClicks: number;
    appClicks: number;
    formSubmits: number;
    calculatorUses: number;
    whatsappRate: number;
  };
  dailySeries: DailyPoint[];
  topSections: CountItem[];
  topTones: CountItem[];
  topProjects: CountItem[];
  sources: CountItem[];
  devices: CountItem[];
  regions: CountItem[];
  locations: CountItem[];
  recentEvents: RecentEventItem[];
}

const EVENT_BADGES: Record<string, { label: string; color: string; bg: string }> = {
  page_view: { label: "Vista", color: "#6EE7B7", bg: "rgba(110, 231, 183, 0.12)" },
  whatsapp_click: { label: "WhatsApp", color: "#34D399", bg: "rgba(52, 211, 153, 0.18)" },
  color_select: { label: "Tono", color: "#F5C26B", bg: "rgba(245, 194, 107, 0.15)" },
  gallery_project_open: { label: "Galería", color: "#38BDF8", bg: "rgba(56, 189, 248, 0.15)" },
  calculator_estimate: { label: "Cotizador", color: "#FB923C", bg: "rgba(251, 146, 60, 0.15)" },
  form_submit: { label: "Formulario", color: "#F4A29E", bg: "rgba(244, 162, 158, 0.18)" },
  app_click: { label: "Clic App", color: "#C084FC", bg: "rgba(192, 132, 252, 0.15)" },
  region_switch: { label: "Región", color: "#94A3B8", bg: "rgba(148, 163, 184, 0.15)" },
};

function formatShortDate(yyyyMmDd: string) {
  const parts = yyyyMmDd.split("-");
  if (parts.length !== 3) return yyyyMmDd;
  return `${parts[2]}/${parts[1]}`;
}

function formatDateTime(iso: string) {
  try {
    return new Intl.DateTimeFormat("es-MX", {
      timeZone: "America/Mexico_City",
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function RankingCard({
  title,
  subtitle,
  items,
  accent,
  emptyText,
}: {
  title: string;
  subtitle: string;
  items: CountItem[];
  accent: string;
  emptyText: string;
}) {
  const max = items.length ? Math.max(...items.map((i) => i.count), 1) : 1;

  return (
    <div
      style={{
        background: "rgba(13, 27, 26, 0.72)",
        border: "1px solid rgba(236, 232, 221, 0.10)",
        borderRadius: "20px",
        padding: "22px 24px",
        display: "flex",
        flexDirection: "column",
        gap: "14px",
      }}
    >
      <div>
        <h3 style={{ margin: 0, fontSize: "1.08rem", color: "#F2EDE4", fontWeight: 600 }}>{title}</h3>
        <p style={{ margin: "4px 0 0", fontSize: "0.82rem", color: "rgba(242, 237, 228, 0.58)" }}>{subtitle}</p>
      </div>

      {!items.length ? (
        <div
          style={{
            padding: "20px 14px",
            borderRadius: "14px",
            background: "rgba(255, 255, 255, 0.03)",
            color: "rgba(242, 237, 228, 0.55)",
            fontSize: "0.86rem",
            textAlign: "center",
          }}
        >
          {emptyText}
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          {items.map((item) => {
            const pct = Math.max(6, Math.round((item.count / max) * 100));
            return (
              <div key={item.label} style={{ display: "flex", flexDirection: "column", gap: "5px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: "10px", fontSize: "0.88rem" }}>
                  <span
                    style={{
                      color: "#ECE8DD",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                    title={item.label}
                  >
                    {item.label}
                  </span>
                  <strong style={{ color: accent, flexShrink: 0 }}>{item.count}</strong>
                </div>
                <div
                  style={{
                    height: "7px",
                    borderRadius: "999px",
                    background: "rgba(255, 255, 255, 0.07)",
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      width: `${pct}%`,
                      height: "100%",
                      borderRadius: "999px",
                      background: accent,
                      transition: "width 0.4s ease",
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function EstadisticasWebPage() {
  const [days, setDays] = useState<number>(30);
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadStats = useCallback(async (rangeDays: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/estadisticas?days=${rangeDays}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "No se pudieron cargar las estadísticas.");
      }
      setData(json);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Error cargando estadísticas.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStats(days);
  }, [days, loadStats]);

  const maxDailySessions = data?.dailySeries.length
    ? Math.max(...data.dailySeries.map((d) => d.sessions), 1)
    : 1;

  return (
    <main
      style={{
        padding: "28px 44px 56px",
        maxWidth: "1600px",
        width: "100%",
        margin: "0 auto",
        display: "flex",
        flexDirection: "column",
        gap: "24px",
      }}
    >
      {/* Encabezado */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-end",
          flexWrap: "wrap",
          gap: "16px",
        }}
      >
        <div>
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              fontSize: "0.72rem",
              letterSpacing: "0.14em",
              textTransform: "uppercase",
              color: "#2DD4BF",
              marginBottom: "8px",
            }}
          >
            ● DATOS REALES EN VIVO · IKALCHUKUM.COM (SOLO ADMINISTRADORES)
          </span>
          <h1 style={{ margin: 0, fontSize: "clamp(1.75rem, 2.5vw, 2.3rem)", color: "#F2EDE4", fontWeight: 600 }}>
            Estadísticas Web
          </h1>
          <p style={{ margin: "6px 0 0", color: "rgba(242, 237, 228, 0.68)", fontSize: "0.94rem" }}>
            Tráfico real, origen de visitas, tonos más vistos, galería y clics de contacto registrados directo desde{" "}
            <strong style={{ color: "#A5BF92" }}>https://ikalchukum.com</strong>.
          </p>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px" }}>
          {[
            { value: 1, label: "Hoy (24 h)" },
            { value: 7, label: "7 días" },
            { value: 30, label: "30 días" },
            { value: 90, label: "90 días" },
          ].map((opt) => {
            const active = days === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setDays(opt.value)}
                style={{
                  padding: "9px 15px",
                  borderRadius: "999px",
                  border: active ? "1px solid #2DD4BF" : "1px solid rgba(236, 232, 221, 0.16)",
                  background: active ? "rgba(45, 212, 191, 0.18)" : "rgba(255, 255, 255, 0.04)",
                  color: active ? "#6EE7B7" : "#ECE8DD",
                  fontSize: "0.84rem",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {opt.label}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => loadStats(days)}
            disabled={loading}
            style={{
              padding: "9px 16px",
              borderRadius: "999px",
              border: "1px solid rgba(165, 191, 146, 0.45)",
              background: "#A5BF92",
              color: "#0C1917",
              fontSize: "0.84rem",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            {loading ? "Cargando..." : "↻ Actualizar"}
          </button>

          <a
            href="https://clarity.microsoft.com/projects/view/zt2l0nhs5p/"
            target="_blank"
            rel="noopener noreferrer"
            style={{
              padding: "9px 15px",
              borderRadius: "999px",
              border: "1px solid rgba(56, 189, 248, 0.4)",
              background: "rgba(56, 189, 248, 0.12)",
              color: "#7DD3FC",
              fontSize: "0.84rem",
              fontWeight: 600,
              textDecoration: "none",
            }}
          >
            Mapas de Calor (Clarity) ↗
          </a>
        </div>
      </div>

      {error && (
        <div
          style={{
            padding: "16px 20px",
            borderRadius: "16px",
            background: "rgba(239, 68, 68, 0.15)",
            border: "1px solid rgba(239, 68, 68, 0.4)",
            color: "#FCA5A5",
          }}
        >
          {error}
        </div>
      )}

      {/* Tarjetas KPI Principales */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
          gap: "16px",
        }}
      >
        {[
          {
            label: "Visitantes Únicos",
            value: data?.summary.uniqueVisitors ?? 0,
            sub: "Dispositivos distintos en el periodo",
            color: "#2DD4BF",
          },
          {
            label: "Sesiones / Visitas",
            value: data?.summary.totalSessions ?? 0,
            sub: `${data?.summary.totalPageViews ?? 0} vistas de sección`,
            color: "#6EE7B7",
          },
          {
            label: "Clics a WhatsApp",
            value: data?.summary.whatsappClicks ?? 0,
            sub: `${data?.summary.whatsappRate ?? 0}% de las sesiones`,
            color: "#34D399",
          },
          {
            label: "Uso del Cotizador",
            value: data?.summary.calculatorUses ?? 0,
            sub: "Cálculos de kits realizados",
            color: "#F5C26B",
          },
          {
            label: "Formularios Enviados",
            value: data?.summary.formSubmits ?? 0,
            sub: "Envíos mundiales / solicitudes",
            color: "#F4A29E",
          },
          {
            label: "Clics a la App",
            value: data?.summary.appClicks ?? 0,
            sub: "Accesos a app.ikalchukum.com",
            color: "#C084FC",
          },
        ].map((kpi) => (
          <div
            key={kpi.label}
            style={{
              background: "rgba(13, 27, 26, 0.78)",
              border: "1px solid rgba(236, 232, 221, 0.10)",
              borderRadius: "20px",
              padding: "20px 22px",
            }}
          >
            <div style={{ fontSize: "0.8rem", color: "rgba(242, 237, 228, 0.65)", marginBottom: "8px" }}>
              {kpi.label}
            </div>
            <div style={{ fontSize: "2.1rem", fontWeight: 700, color: kpi.color, lineHeight: 1.05 }}>
              {loading && !data ? "—" : kpi.value.toLocaleString("es-MX")}
            </div>
            <div style={{ fontSize: "0.78rem", color: "rgba(242, 237, 228, 0.52)", marginTop: "8px" }}>
              {kpi.sub}
            </div>
          </div>
        ))}
      </div>

      {/* Gráfica Diaria de Visitas Reales */}
      <div
        style={{
          background: "rgba(13, 27, 26, 0.72)",
          border: "1px solid rgba(236, 232, 221, 0.10)",
          borderRadius: "22px",
          padding: "24px",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "12px",
            marginBottom: "18px",
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: "1.15rem", color: "#F2EDE4", fontWeight: 600 }}>
              Evolución diaria de visitas reales
            </h2>
            <p style={{ margin: "4px 0 0", fontSize: "0.82rem", color: "rgba(242, 237, 228, 0.56)" }}>
              Hora local de Mérida, Yucatán · Barra turquesa: sesiones únicas · Punto verde: clics WhatsApp
            </p>
          </div>
          {data?.generatedAt && (
            <span style={{ fontSize: "0.78rem", color: "rgba(242, 237, 228, 0.5)" }}>
              Actualizado: {formatDateTime(data.generatedAt)}
            </span>
          )}
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: `repeat(${Math.max(data?.dailySeries.length || 1, 1)}, minmax(14px, 1fr))`,
            gap: "6px",
            alignItems: "end",
            height: "170px",
            paddingTop: "18px",
          }}
        >
          {(data?.dailySeries || []).map((point) => {
            const barPct = point.sessions > 0 ? Math.max(10, Math.round((point.sessions / maxDailySessions) * 100)) : 3;
            return (
              <div
                key={point.date}
                title={`${point.date}: ${point.sessions} sesiones · ${point.pageViews} vistas · ${point.whatsapp} clics WhatsApp`}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "flex-end",
                  height: "100%",
                  gap: "6px",
                }}
              >
                <span style={{ fontSize: "0.68rem", color: point.sessions > 0 ? "#6EE7B7" : "transparent" }}>
                  {point.sessions}
                </span>
                <div
                  style={{
                    width: "100%",
                    maxWidth: "34px",
                    height: `${barPct}%`,
                    borderRadius: "8px 8px 4px 4px",
                    background:
                      point.sessions > 0
                        ? "linear-gradient(180deg, #2DD4BF 0%, rgba(29, 128, 136, 0.55) 100%)"
                        : "rgba(255, 255, 255, 0.06)",
                    position: "relative",
                  }}
                >
                  {point.whatsapp > 0 && (
                    <span
                      style={{
                        position: "absolute",
                        top: "-6px",
                        left: "50%",
                        transform: "translateX(-50%)",
                        width: "8px",
                        height: "8px",
                        borderRadius: "50%",
                        background: "#34D399",
                        boxShadow: "0 0 8px #34D399",
                      }}
                    />
                  )}
                </div>
                <span style={{ fontSize: "0.64rem", color: "rgba(242, 237, 228, 0.5)" }}>
                  {formatShortDate(point.date)}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Desgloses de Comportamiento */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
          gap: "18px",
        }}
      >
        <RankingCard
          title="Ubicación de Visitantes"
          subtitle="Ciudad y país detectados en tiempo real"
          items={data?.locations || []}
          accent="#2DD4BF"
          emptyText="Aún no hay visitas registradas en este periodo."
        />
        <RankingCard
          title="Origen del Tráfico"
          subtitle="Desde dónde llegan a ikalchukum.com"
          items={data?.sources || []}
          accent="#38BDF8"
          emptyText="Las fuentes (Google, Instagram, Directo...) aparecerán conforme lleguen visitas."
        />
        <RankingCard
          title="Secciones Más Visitadas"
          subtitle="Vistas por módulo de la web"
          items={data?.topSections || []}
          accent="#6EE7B7"
          emptyText="Sin vistas registradas en este rango."
        />
        <RankingCard
          title="Tonos Más Explorados"
          subtitle="Clics en los 9 acabados de la paleta"
          items={data?.topTones || []}
          accent="#F5C26B"
          emptyText="Aquí verás qué tonos seleccionan más tus clientes."
        />
        <RankingCard
          title="Proyectos Más Abiertos en Galería"
          subtitle="Álbumes que más interés generan"
          items={data?.topProjects || []}
          accent="#F4A29E"
          emptyText="Aquí aparecerán los proyectos que abran en la galería."
        />
        <RankingCard
          title="Región y Dispositivos"
          subtitle="Idioma elegido y tipo de pantalla"
          items={[...(data?.regions || []), ...(data?.devices || [])]}
          accent="#C084FC"
          emptyText="Sin sesiones registradas todavía."
        />
      </div>

      {/* Bitácora Real de Actividad Reciente */}
      <div
        style={{
          background: "rgba(13, 27, 26, 0.72)",
          border: "1px solid rgba(236, 232, 221, 0.10)",
          borderRadius: "22px",
          padding: "24px",
        }}
      >
        <h2 style={{ margin: "0 0 6px", fontSize: "1.15rem", color: "#F2EDE4", fontWeight: 600 }}>
          Actividad reciente en ikalchukum.com
        </h2>
        <p style={{ margin: "0 0 18px", fontSize: "0.82rem", color: "rgba(242, 237, 228, 0.56)" }}>
          Últimos 30 eventos reales capturados sin datos de prueba
        </p>

        {!data?.recentEvents.length ? (
          <div
            style={{
              padding: "28px 16px",
              borderRadius: "14px",
              background: "rgba(255, 255, 255, 0.03)",
              color: "rgba(242, 237, 228, 0.6)",
              textAlign: "center",
              fontSize: "0.9rem",
            }}
          >
            Aún no hay eventos registrados. En cuanto alguien abra{" "}
            <strong style={{ color: "#6EE7B7" }}>https://ikalchukum.com</strong>, sus visitas, tonos vistos y clics en
            WhatsApp aparecerán aquí automáticamente.
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.86rem" }}>
              <thead>
                <tr style={{ borderBottom: "1px solid rgba(236, 232, 221, 0.12)", color: "rgba(242, 237, 228, 0.55)", textAlign: "left" }}>
                  <th style={{ padding: "10px 12px" }}>Fecha y Hora</th>
                  <th style={{ padding: "10px 12px" }}>Evento</th>
                  <th style={{ padding: "10px 12px" }}>Sección / Detalle</th>
                  <th style={{ padding: "10px 12px" }}>Ubicación</th>
                  <th style={{ padding: "10px 12px" }}>Origen</th>
                  <th style={{ padding: "10px 12px" }}>Dispositivo</th>
                </tr>
              </thead>
              <tbody>
                {data.recentEvents.map((ev) => {
                  const badge = EVENT_BADGES[ev.eventType] || {
                    label: ev.eventType,
                    color: "#ECE8DD",
                    bg: "rgba(255, 255, 255, 0.08)",
                  };
                  return (
                    <tr key={ev.id} style={{ borderBottom: "1px solid rgba(236, 232, 221, 0.06)" }}>
                      <td style={{ padding: "10px 12px", color: "rgba(242, 237, 228, 0.72)", whiteSpace: "nowrap" }}>
                        {formatDateTime(ev.createdAt)}
                      </td>
                      <td style={{ padding: "10px 12px" }}>
                        <span
                          style={{
                            display: "inline-block",
                            padding: "3px 10px",
                            borderRadius: "999px",
                            fontSize: "0.74rem",
                            fontWeight: 700,
                            color: badge.color,
                            background: badge.bg,
                          }}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td style={{ padding: "10px 12px", color: "#F2EDE4" }}>
                        {ev.page}
                        {ev.target ? (
                          <span style={{ color: "rgba(242, 237, 228, 0.62)" }}> · {ev.target}</span>
                        ) : null}
                      </td>
                      <td style={{ padding: "10px 12px", color: "rgba(242, 237, 228, 0.8)" }}>{ev.location}</td>
                      <td style={{ padding: "10px 12px", color: "#7DD3FC" }}>{ev.referrer}</td>
                      <td style={{ padding: "10px 12px", color: "rgba(242, 237, 228, 0.72)" }}>
                        {ev.device === "mobile" ? "Móvil" : ev.device === "tablet" ? "Tablet" : "Escritorio"} ·{" "}
                        {ev.region === "usa" ? "🇺🇸" : "🇲🇽"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  );
}
