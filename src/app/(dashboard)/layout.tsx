"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Link from "next/link";
import "../globals.css";
import { getPendingFreightCountAction } from "@/app/(dashboard)/cotizaciones/actions";

const SEGMENTS: Record<string, { color: string; rgb: string; bg: string; tag: string }> = {
  "/": { color: "#6EE7B7", rgb: "110, 231, 183", bg: "#0E1B19", tag: "GENERAL" },             // Dashboard (Verde Jade)
  "/clientes": { color: "#F4A29E", rgb: "244, 162, 158", bg: "#12191A", tag: "CRM" },         // Clientes (Palo de Rosa)
  "/cotizaciones": { color: "#F5C26B", rgb: "245, 194, 107", bg: "#131C19", tag: "VENTAS" },  // Cotizaciones (Amarillo Hacienda)
  "/pedidos": { color: "#38BDF8", rgb: "56, 189, 248", bg: "#0D1A1C", tag: "DESPACHO" },      // Pedidos (Azul Maya)
  "/inventario": { color: "#A5DF72", rgb: "165, 223, 114", bg: "#0F1C18", tag: "ALMACÉN" },   // Inventario (Salvia Botánica)
  "/comisiones": { color: "#FB923C", rgb: "251, 146, 60", bg: "#141B18", tag: "EQUIPO" },     // Comisiones (Pixoy Terracota)
  "/finanzas": { color: "#34D399", rgb: "52, 211, 153", bg: "#0E1C19", tag: "TESORERÍA" },    // Finanzas (Esmeralda)
  "/estadisticas": { color: "#2DD4BF", rgb: "45, 212, 191", bg: "#0D1B1C", tag: "WEB ANALYTICS" }, // Estadísticas Web (Turquesa Cenote)
  "/sofia": { color: "#C084FC", rgb: "192, 132, 252", bg: "#10191C", tag: "WHATSAPP IA" },    // Sofía IA (Amatista IA)
  "/respaldos": { color: "#818CF8", rgb: "129, 140, 248", bg: "#0F191C", tag: "SISTEMA" }     // Respaldos (Índigo Mineral)
};

const getSegmentConfig = (path: string) => {
  if (path.startsWith("/clientes")) return SEGMENTS["/clientes"];
  if (path.startsWith("/cotizaciones")) return SEGMENTS["/cotizaciones"];
  if (path.startsWith("/pedidos")) return SEGMENTS["/pedidos"];
  if (path.startsWith("/inventario")) return SEGMENTS["/inventario"];
  if (path.startsWith("/comisiones")) return SEGMENTS["/comisiones"];
  if (path.startsWith("/finanzas")) return SEGMENTS["/finanzas"];
  if (path.startsWith("/estadisticas")) return SEGMENTS["/estadisticas"];
  if (path.startsWith("/sofia")) return SEGMENTS["/sofia"];
  if (path.startsWith("/respaldos")) return SEGMENTS["/respaldos"];
  return SEGMENTS["/"];
};

export default function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const pathname = usePathname();
  const router = useRouter();
  const [userName, setUserName] = useState("Cargando...");
  const [userRole, setUserRole] = useState("VENDEDOR");
  const [pendingFreightCount, setPendingFreightCount] = useState(0);

  // Helper client-side para leer cookies
  useEffect(() => {
    const getCookie = (name: string) => {
      if (typeof document === "undefined") return "";
      const value = `; ${document.cookie}`;
      const parts = value.split(`; ${name}=`);
      if (parts.length === 2) return decodeURIComponent(parts.pop()?.split(";").shift() || "");
      return "";
    };

    const role = getCookie("user_role") || "VENDEDOR";
    setUserName(getCookie("user_name") || "Usuario");
    setUserRole(role);

    // Fetch count if Admin, Bodega or Vendedor
    if (role === "BODEGA" || role === "ADMIN" || role === "VENDEDOR") {
      getPendingFreightCountAction().then((res) => {
        setPendingFreightCount(res.count);
      });

      const interval = setInterval(() => {
        getPendingFreightCountAction().then((res) => {
          setPendingFreightCount(res.count);
        });
      }, 30000);
      return () => clearInterval(interval);
    }
  }, []);

  const handleLogout = async () => {
    if (!confirm("¿Seguro que deseas cerrar la sesión?")) return;

    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
      });

      if (response.ok) {
        router.push("/login");
        router.refresh();
      } else {
        alert("Error al cerrar sesión");
      }
    } catch (error) {
      console.error(error);
      alert("Error al intentar conectar con el servidor");
    }
  };

  const navItems = [
    {
      name: "Dashboard",
      path: "/",
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"></rect><rect x="14" y="3" width="7" height="7" rx="1.5"></rect><rect x="14" y="14" width="7" height="7" rx="1.5"></rect><rect x="3" y="14" width="7" height="7" rx="1.5"></rect></svg>
      )
    },
    {
      name: "Clientes",
      path: "/clientes",
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>
      )
    },
    {
      name: "Cotizaciones",
      path: "/cotizaciones",
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>
      )
    },
    {
      name: "Pedidos",
      path: "/pedidos",
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><circle cx="9" cy="21" r="1"></circle><circle cx="20" cy="21" r="1"></circle><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path></svg>
      )
    },
    {
      name: "Inventario",
      path: "/inventario",
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path><polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline><line x1="12" y1="22.08" x2="12" y2="12"></line></svg>
      )
    },
    {
      name: "Comisiones",
      path: "/comisiones",
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="1" x2="12" y2="23"></line><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path></svg>
      )
    },
    {
      name: "Finanzas",
      path: "/finanzas",
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="20" x2="18" y2="10"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="6" y1="20" x2="6" y2="14"></line></svg>
      )
    },
    {
      name: "Estadísticas",
      path: "/estadisticas",
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline></svg>
      )
    },
    {
      name: "Sofía IA",
      path: "/sofia",
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
      )
    },
    {
      name: "Respaldos",
      path: "/respaldos",
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>
      )
    }
  ].filter(item => {
    if (userRole === "BODEGA") {
      return ["Dashboard", "Pedidos", "Inventario", "Cotizaciones"].includes(item.name);
    }
    if (item.name === "Respaldos" || item.name === "Finanzas" || item.name === "Estadísticas") {
      return userRole === "ADMIN";
    }
    return true;
  });

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const currentSegment = getSegmentConfig(pathname);

  const customStyles = {
    position: "relative",
    "--border-color-hover": "rgba(165, 191, 146, 0.38)",
    "--shadow-glow": "0 0 24px rgba(24, 71, 69, 0.45)",
    "--bg-app": currentSegment.bg
  } as React.CSSProperties;

  return (
    <div className="layout-container" style={customStyles}>
      {/* Solid Deep Cenote Base Canvas */}
      <div style={{
        position: "fixed",
        inset: 0,
        backgroundColor: currentSegment.bg,
        zIndex: -3,
        pointerEvents: "none",
        transition: "background-color 0.7s ease"
      }} />

      {/* Subtle Chukum Architectural Texture Backdrop */}
      <div style={{
        position: "fixed",
        top: "-40px",
        left: "-40px",
        right: "-40px",
        bottom: "-40px",
        backgroundImage: "url('/bg-chukum.jpg')",
        backgroundSize: "cover",
        backgroundPosition: "center",
        filter: "blur(24px) saturate(0.45) contrast(1.05)",
        opacity: 0.09,
        zIndex: -2,
        pointerEvents: "none"
      }} />

      {/* Cenote Radial Mist & Warm Limestone Rim Glow */}
      <div style={{
        position: "fixed",
        inset: 0,
        backgroundImage: `
          radial-gradient(ellipse at 12% 0%, rgba(24, 71, 69, 0.48) 0px, transparent 52%),
          radial-gradient(ellipse at 88% 12%, rgba(165, 191, 146, 0.10) 0px, transparent 45%),
          radial-gradient(ellipse at 100% 100%, rgba(218, 200, 176, 0.08) 0px, transparent 48%)
        `,
        zIndex: -1,
        pointerEvents: "none",
        transition: "all 0.8s ease"
      }} />

      {/* Mobile Top Header */}
      <header className="mobile-header">
        <button
          onClick={() => setIsSidebarOpen(true)}
          className="menu-toggle-btn"
          aria-label="Abrir menú"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><line x1="3" y1="12" x2="21" y2="12"></line><line x1="3" y1="6" x2="21" y2="6"></line><line x1="3" y1="18" x2="21" y2="18"></line></svg>
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <img src="/logo.png" alt="Logo" style={{ width: '30px', height: '30px', objectFit: 'contain' }} />
          <span className="brand-name" style={{ fontSize: '1.08rem' }}>IKAL CHUKUM</span>
        </div>
        <div style={{ width: '38px' }}></div>
      </header>

      {/* Sidebar Drawer Overlay */}
      <div
        className={`sidebar-overlay ${isSidebarOpen ? "open" : ""}`}
        onClick={() => setIsSidebarOpen(false)}
      ></div>

      <aside className={`sidebar ${isSidebarOpen ? "open" : ""}`}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Link href="/" style={{ textDecoration: 'none' }} className="brand-section">
            <img src="/logo.png" alt="Logo IkalChukum" style={{ width: '38px', height: '38px', objectFit: 'contain', borderRadius: '10px' }} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <span className="brand-name" style={{ lineHeight: 1.05 }}>IKAL CHUKUM</span>
              <span className="chukum-micro-label" style={{ fontSize: '0.62rem', color: 'var(--text-muted)' }}>
                ERP • MÉXICO & EE.UU.
              </span>
            </div>
          </Link>
          <button
            className="sidebar-close-btn"
            onClick={() => setIsSidebarOpen(false)}
          >
            ×
          </button>
        </div>

        <nav className="nav-group">
          {navItems.map((item) => {
            const isActive = item.path === "/" ? pathname === "/" : pathname.startsWith(item.path);
            const itemSegment = getSegmentConfig(item.path);

            return (
              <Link
                key={item.path}
                href={item.path}
                className={`nav-link ${isActive ? "active" : ""}`}
                onClick={() => setIsSidebarOpen(false)}
                style={{
                  "--nav-accent": itemSegment.color,
                  "--nav-rgb": itemSegment.rgb,
                } as React.CSSProperties}
              >
                <span
                  style={{
                    color: itemSegment.color,
                    display: 'inline-flex',
                    alignItems: 'center',
                    opacity: isActive ? 1 : 0.85,
                    transition: 'all 0.25s ease'
                  }}
                  className="nav-icon-wrapper"
                >
                  {item.icon}
                </span>
                <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                  <span>{item.name}</span>
                  {item.name === "Cotizaciones" && pendingFreightCount > 0 && (
                    <span style={{
                      background: '#F5C26B',
                      color: '#121E1C',
                      fontFamily: 'var(--font-display)',
                      fontSize: '0.7rem',
                      fontWeight: 800,
                      padding: '2px 8px',
                      borderRadius: '999px',
                      lineHeight: '1.1',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      boxShadow: '0 0 10px rgba(245, 194, 107, 0.45)',
                    }}>
                      {pendingFreightCount}
                    </span>
                  )}
                </span>
              </Link>
            );
          })}
        </nav>

        {/* Official Natural Kit Showcase Card (matching website presentation) */}
        <div style={{
          marginTop: 'auto',
          padding: '14px 12px 12px 12px',
          borderRadius: '18px',
          background: 'linear-gradient(180deg, rgba(24, 71, 69, 0.25) 0%, rgba(15, 29, 27, 0.65) 100%)',
          border: '1px solid rgba(236, 232, 221, 0.10)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '8px',
          width: '100%',
        }}>
          <img
            src="/kit-chukum.png"
            alt="Kit Oficial Ikal Chukum"
            style={{
              width: '86%',
              maxHeight: '145px',
              objectFit: 'contain',
              filter: 'drop-shadow(0 10px 18px rgba(4, 10, 9, 0.55))'
            }}
          />
          <div style={{ textAlign: 'center', width: '100%', borderTop: '1px solid rgba(236, 232, 221, 0.08)', paddingTop: '8px' }}>
            <div className="chukum-micro-label" style={{ fontSize: '0.72rem', color: '#A5BF92' }}>
              Kit Ikal Chukum
            </div>
          </div>
        </div>

        <div className="sidebar-footer" style={{ display: "flex", flexDirection: "column", gap: "12px", borderTop: "1px solid var(--border-color)", paddingTop: "16px", marginTop: "4px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "12px", width: "100%" }}>
            <div className="avatar">
              {userName && userName !== "Cargando..." ? userName.charAt(0).toUpperCase() : "I"}
            </div>
            <div className="user-info" style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
              <span className="user-name" style={{ textOverflow: "ellipsis", overflow: "hidden", whiteSpace: "nowrap", fontWeight: 600 }}>{userName}</span>
              <span className="user-role">{userRole}</span>
            </div>
          </div>
          <button
            onClick={handleLogout}
            style={{
              background: "rgba(242, 237, 228, 0.04)",
              border: "1px solid rgba(236, 232, 221, 0.14)",
              color: "#E4A499",
              padding: "9px 14px",
              borderRadius: "999px",
              fontFamily: "var(--font-display)",
              fontSize: "0.78rem",
              fontWeight: 700,
              letterSpacing: "0.06em",
              textTransform: "uppercase",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "6px",
              width: "100%",
              transition: "all 0.2s ease"
            }}
            className="logout-btn"
          >
            Cerrar Sesión
          </button>
        </div>
      </aside>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        {/* Architectural Top Module Tray (matching ikalchukum.com bordered dark tray) */}
        <div style={{
          padding: '28px 44px 0px 44px',
          maxWidth: '1600px',
          width: '100%',
          margin: '0 auto'
        }} className="top-nav-tabs-container">
          <div className="cenote-nav-tray">
            {navItems.map((item) => {
              const isActive = item.path === "/" ? pathname === "/" : pathname.startsWith(item.path);
              const itemSegment = getSegmentConfig(item.path);

              return (
                <Link
                  key={item.path}
                  href={item.path}
                  className={`cenote-nav-card ${isActive ? "active" : ""}`}
                  style={{
                    "--nav-accent": itemSegment.color,
                    "--nav-rgb": itemSegment.rgb,
                  } as React.CSSProperties}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: '8px' }}>
                    <span className="cenote-nav-icon-circle">
                      {item.icon}
                    </span>

                    {item.name === "Cotizaciones" && pendingFreightCount > 0 ? (
                      <span style={{
                        background: '#F5C26B',
                        color: '#121E1C',
                        fontFamily: 'var(--font-display)',
                        fontSize: '0.68rem',
                        fontWeight: 800,
                        padding: '2px 8px',
                        borderRadius: '999px',
                        lineHeight: '1.1',
                        boxShadow: '0 0 12px rgba(245, 194, 107, 0.5)',
                      }}>
                        {pendingFreightCount}
                      </span>
                    ) : (
                      <span
                        className="chukum-micro-label cenote-nav-tag"
                        style={{
                          fontSize: '0.58rem',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {itemSegment.tag}
                      </span>
                    )}
                  </div>

                  <span className="cenote-nav-title">
                    {item.name}
                  </span>
                </Link>
              );
            })}
          </div>
        </div>

        {children}
      </div>
    </div>
  );
}
