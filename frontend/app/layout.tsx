import type { Metadata } from "next";
import "./globals.css";
import Nav from "@/components/layout/Nav";

export const metadata: Metadata = {
  title: "FlowForge - durable workflow automation",
  description:
    "A mini Zapier/n8n with durable execution: visual builder, retries with backoff, persisted delays, idempotent side effects. Java 21 + Spring Boot + Next.js.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Nav />
        <main>{children}</main>
        <footer className="footer">
          <div className="container mono">
            flowforge_ · durable execution, honest scope · Java 21 · Spring Boot · Next.js · Three.js · Matter.js
          </div>
        </footer>
      </body>
    </html>
  );
}
