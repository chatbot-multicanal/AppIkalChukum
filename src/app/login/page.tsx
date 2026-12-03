"use client";

import { useState, FormEvent } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email, password }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Error al iniciar sesión");
      }

      router.push("/");
      router.refresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div style={containerStyle}>
      {/* Subtle Chukum Texture Plane */}
      <div
        style={{
          position: "fixed",
          inset: "-40px",
          backgroundImage: "url('/bg-chukum.jpg')",
          backgroundSize: "cover",
          backgroundPosition: "center",
          filter: "blur(26px) saturate(0.45)",
          opacity: 0.11,
          pointerEvents: "none",
        }}
      />

      <div className="animate-fade-in" style={cardStyle}>
        {/* Logo Section */}
        <div style={logoContainerStyle}>
          <img
            src="/logo.png"
            alt="Logo IkalChukum"
            style={{ width: "74px", height: "74px", objectFit: "contain", marginBottom: "14px" }}
          />
          <span
            style={{
              fontFamily: "'Jura', sans-serif",
              fontSize: "0.68rem",
              fontWeight: 700,
              letterSpacing: "0.18em",
              textTransform: "uppercase",
              color: "#A5BF92",
              marginBottom: "6px",
            }}
          >
            PLATAFORMA DE OPERACIONES • MÉXICO & EE.UU.
          </span>
          <h1 style={titleStyle}>IKAL CHUKUM</h1>
          <p style={subtitleStyle}>Sistema Integral CRM-ERP • Acabados Naturales</p>
        </div>

        {error && (
          <div style={errorContainerStyle}>
            <span style={{ fontSize: "14px" }}>⚠️ {error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} style={formStyle}>
          <div style={inputGroupStyle}>
            <label htmlFor="email" style={labelStyle}>
              CORREO ELECTRÓNICO
            </label>
            <input
              id="email"
              type="email"
              placeholder="ejemplo@ikalchukum.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              disabled={isLoading}
              style={inputStyle}
            />
          </div>

          <div style={inputGroupStyle}>
            <label htmlFor="password" style={labelStyle}>
              CONTRASEÑA
            </label>
            <input
              id="password"
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              disabled={isLoading}
              style={inputStyle}
            />
          </div>

          <button
            type="submit"
            disabled={isLoading}
            style={isLoading ? buttonDisabledStyle : buttonStyle}
          >
            {isLoading ? "Ingresando..." : "Iniciar Sesión"}
          </button>
        </form>

        {/* Iconic 4-Tone Chukum Material Signature Bar */}
        <div style={swatchStripStyle} aria-hidden="true">
          <span style={{ ...swatchChipStyle, background: "#DAC8B0" }} />
          <span style={{ ...swatchChipStyle, background: "#D6D1B8" }} />
          <span style={{ ...swatchChipStyle, background: "#CED6D1" }} />
          <span style={{ ...swatchChipStyle, background: "#1B4E4C" }} />
        </div>

        <div style={footerStyle}>
          <span>Acceso restringido a personal autorizado • ikalchukum.com</span>
        </div>
      </div>
    </div>
  );
}

const containerStyle: React.CSSProperties = {
  backgroundColor: "#0E1B19",
  backgroundImage: `
    radial-gradient(ellipse at 15% 10%, rgba(24, 71, 69, 0.55) 0px, transparent 52%),
    radial-gradient(ellipse at 85% 90%, rgba(165, 191, 146, 0.12) 0px, transparent 48%),
    radial-gradient(ellipse at 50% 100%, rgba(218, 200, 176, 0.08) 0px, transparent 50%)
  `,
  minHeight: "100vh",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
  padding: "20px",
  color: "#F2EDE4",
  position: "relative",
  overflow: "hidden",
};

const cardStyle: React.CSSProperties = {
  position: "relative",
  zIndex: 2,
  background: "linear-gradient(180deg, rgba(18, 33, 30, 0.92) 0%, rgba(13, 25, 23, 0.96) 100%)",
  backdropFilter: "blur(22px)",
  WebkitBackdropFilter: "blur(22px)",
  border: "1px solid rgba(236, 232, 221, 0.14)",
  borderRadius: "28px",
  width: "100%",
  maxWidth: "430px",
  padding: "40px 36px 32px 36px",
  boxShadow: "0 28px 60px -18px rgba(4, 10, 9, 0.78), inset 0 1px 0 rgba(242, 237, 228, 0.08)",
};

const logoContainerStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  marginBottom: "28px",
  textAlign: "center",
};

const titleStyle: React.CSSProperties = {
  fontFamily: "'Jura', sans-serif",
  fontSize: "1.95rem",
  fontWeight: 700,
  letterSpacing: "0.1em",
  background: "linear-gradient(135deg, #F4F0E7 0%, #A5BF92 100%)",
  WebkitBackgroundClip: "text",
  WebkitTextFillColor: "transparent",
  marginBottom: "4px",
};

const subtitleStyle: React.CSSProperties = {
  color: "#B0BEB8",
  fontSize: "0.86rem",
  fontWeight: 500,
};

const errorContainerStyle: React.CSSProperties = {
  backgroundColor: "rgba(224, 108, 95, 0.12)",
  border: "1px solid rgba(224, 108, 95, 0.30)",
  borderRadius: "14px",
  color: "#F29C91",
  padding: "12px 16px",
  marginBottom: "20px",
  fontWeight: 500,
};

const formStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "18px",
};

const inputGroupStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "7px",
};

const labelStyle: React.CSSProperties = {
  fontFamily: "'Jura', sans-serif",
  color: "#B0BEB8",
  fontSize: "0.72rem",
  fontWeight: 700,
  letterSpacing: "0.14em",
};

const inputStyle: React.CSSProperties = {
  backgroundColor: "rgba(9, 18, 16, 0.72)",
  border: "1px solid rgba(236, 232, 221, 0.14)",
  borderRadius: "14px",
  color: "#F2EDE4",
  padding: "13px 16px",
  fontSize: "0.94rem",
  outline: "none",
  transition: "all 0.2s ease",
  width: "100%",
};

const buttonStyle: React.CSSProperties = {
  background: "linear-gradient(135deg, #A9C396 0%, #96B383 100%)",
  color: "#0E1B19",
  border: "1px solid rgba(255, 255, 255, 0.25)",
  borderRadius: "999px",
  padding: "14px 24px",
  fontFamily: "'Jura', sans-serif",
  fontSize: "0.98rem",
  fontWeight: 700,
  letterSpacing: "0.04em",
  cursor: "pointer",
  boxShadow: "0 10px 28px rgba(165, 191, 146, 0.28)",
  marginTop: "8px",
  transition: "all 0.25s ease",
};

const buttonDisabledStyle: React.CSSProperties = {
  ...buttonStyle,
  background: "rgba(165, 191, 146, 0.35)",
  color: "rgba(14, 27, 25, 0.65)",
  cursor: "not-allowed",
  boxShadow: "none",
};

const swatchStripStyle: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(4, 1fr)",
  gap: "8px",
  marginTop: "26px",
};

const swatchChipStyle: React.CSSProperties = {
  height: "6px",
  borderRadius: "999px",
  opacity: 0.9,
};

const footerStyle: React.CSSProperties = {
  textAlign: "center",
  color: "#798B85",
  fontSize: "0.74rem",
  marginTop: "14px",
};
