import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const jetbrains = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains" });
import Nav from "@/components/layout/Nav";
import BackendWarmup from "@/components/layout/BackendWarmup";

export const metadata: Metadata = {
  icons: { icon: "/icon.svg" },
  title: "FlowForge - durable workflow automation",
  description:
    "A mini Zapier/n8n with durable execution: visual builder, retries with backoff, persisted delays, idempotent side effects. Java 21 + Spring Boot + Next.js.",
  metadataBase: new URL("https://flowforge-neon-tau.vercel.app"),
  openGraph: {
    title: "FlowForge - workflows that survive crashes",
    description: "Durable workflow automation: visual builder, retries, persisted delays, idempotent effects. Java 21 + Spring Boot + Next.js.",
    url: "https://flowforge-neon-tau.vercel.app",
    siteName: "FlowForge",
    type: "website",
  },
  twitter: { card: "summary_large_image", title: "FlowForge - workflows that survive crashes", description: "Durable workflow automation engine. Read the user manual at /manual." },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrains.variable}`}>
      <body>
        <BackendWarmup />
        <Nav />
        <main>{children}</main>
        <footer className="footer">
          <div className="container" style={{ display: "flex", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap" }}>
            <strong style={{ color: "#fafafa" }}>FlowForge</strong>
            <span className="mono" style={{ fontSize: "0.8rem" }}><a href="/manual">Manual</a> · <a href="https://github.com/Arifcodes11/flowforge-workflow-engine" target="_blank" rel="noreferrer">GitHub</a> · Java 21 · Spring Boot 3 · Postgres · Next.js</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
