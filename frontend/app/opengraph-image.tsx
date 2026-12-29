import { ImageResponse } from "next/og";

// Share card (1200x630), generated at build/request time so no binary
// asset needs to live in the repo. Monochrome pentagon identity matching
// the landing page; copy mirrors the prepared share card.
export const alt =
  "FlowForge - Workflows that survive crashes. Durable workflow engine, Java 21.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          backgroundColor: "#050505",
          color: "#fafafa",
          padding: "64px 72px",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", width: 680 }}>
          <div
            style={{
              display: "flex",
              fontFamily: "monospace",
              fontSize: 24,
              letterSpacing: 2,
              color: "#a3a3a3",
              marginBottom: 36,
            }}
          >
            flowforge_ · DURABLE WORKFLOW ENGINE · JAVA 21
          </div>
          <div
            style={{
              display: "flex",
              fontSize: 82,
              fontWeight: 800,
              lineHeight: 1.05,
              letterSpacing: -2,
              marginBottom: 28,
            }}
          >
            Workflows that survive crashes.
          </div>
          <div
            style={{
              display: "flex",
              fontSize: 30,
              lineHeight: 1.35,
              color: "#d4d4d4",
              marginBottom: 40,
            }}
          >
            Visual automations that pause, crash, restart and pick up exactly
            where they stopped.
          </div>
          <div
            style={{
              display: "flex",
              width: 520,
              height: 3,
              backgroundColor: "#fafafa",
              marginBottom: 24,
            }}
          />
          <div
            style={{
              display: "flex",
              fontFamily: "monospace",
              fontSize: 26,
              fontWeight: 700,
              marginBottom: 10,
            }}
          >
            flowforge-neon-tau.vercel.app
          </div>
          <div
            style={{
              display: "flex",
              fontFamily: "monospace",
              fontSize: 22,
              color: "#a3a3a3",
            }}
          >
            Spring Boot · Next.js · journal · retries · replay
          </div>
        </div>
        <div style={{ display: "flex", marginLeft: 24 }}>
          <svg width="380" height="380" viewBox="0 0 380 380">
            <polygon
              points="190,18 354,137 291,330 89,330 26,137"
              fill="none"
              stroke="#fafafa"
              strokeWidth="5"
              strokeLinejoin="round"
            />
            <polygon
              points="190,72 303,154 260,287 120,287 77,154"
              fill="none"
              stroke="#737373"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <polygon
              points="190,122 258,171 232,251 148,251 122,171"
              fill="none"
              stroke="#525252"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <circle cx="190" cy="18" r="10" fill="#fafafa" />
            <circle cx="354" cy="137" r="10" fill="#fafafa" />
            <circle cx="291" cy="330" r="10" fill="#fafafa" />
            <circle cx="89" cy="330" r="10" fill="#fafafa" />
            <circle cx="26" cy="137" r="10" fill="#fafafa" />
          </svg>
        </div>
      </div>
    ),
    { ...size },
  );
}
