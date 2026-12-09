import { ImageResponse } from "next/og";

export const alt = "OppSync — AI Career & Productivity OS";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#FFFFFF",
          padding: "64px",
          border: "12px solid #F8FAFC",
          fontFamily: "system-ui, sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
          <div
            style={{
              width: "56px",
              height: "56px",
              borderRadius: "14px",
              backgroundColor: "#4F46E5",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#FFFFFF",
              fontSize: "28px",
              fontWeight: 700,
            }}
          >
            O
          </div>
          <div style={{ display: "flex", fontSize: "34px", fontWeight: 700, color: "#0F172A" }}>
            <span>Opp</span>
            <span style={{ color: "#4F46E5" }}>Sync</span>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div
            style={{
              fontSize: "56px",
              fontWeight: 700,
              lineHeight: 1.1,
              color: "#0F172A",
              letterSpacing: "-0.03em",
            }}
          >
            Your entire career journey. Intelligently connected.
          </div>
          <div style={{ fontSize: "26px", color: "#64748B", maxWidth: "950px" }}>
            Discover verified opportunities, manage deadlines, master new skills and
            showcase your achievements — all in one AI-powered workspace.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderTop: "2px solid #E2E8F0",
            paddingTop: "24px",
            fontSize: "20px",
            color: "#475569",
          }}
        >
          <span>Discover · Organize · Learn · Achieve · Showcase</span>
          <span style={{ color: "#4F46E5", fontWeight: 600 }}>
            AI Career &amp; Productivity OS
          </span>
        </div>
      </div>
    ),
    { ...size }
  );
}
