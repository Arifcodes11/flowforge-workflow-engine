"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, setToken, type AuthResponse } from "@/lib/api";
import Hero3D from "@/components/landing/Hero3D";

export default function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api<AuthResponse>(`/api/auth/${mode}`, {
        method: "POST",
        body: JSON.stringify(mode === "register" ? { name, email, password } : { email, password }),
      });
      setToken(res.token);
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={`auth-page auth-${mode}`}>
      <div className="auth-dots" aria-hidden="true" />
      <div className="auth-grid">
        <div className="auth-visual auth-enter-visual">
          <Hero3D />
          <span className="lp-pill lp-pill-trigger auth-pill auth-pill-a" aria-hidden="true">webhook</span>
          <span className="lp-pill lp-pill-action auth-pill auth-pill-b" aria-hidden="true">send.email</span>
          <span className="lp-pill lp-pill-control auth-pill auth-pill-c" aria-hidden="true">retry x3</span>
          <div className="auth-visual-copy">
            <span className="lp-eyebrow">● DURABLE WORKFLOW ENGINE · JAVA 21</span>
            <p className="auth-visual-head">
              Workflows that survive <span className="lp-hl">crashes.</span>
            </p>
            <p className="auth-visual-sub">
              Visual automations that pause, crash, restart and pick up exactly where they stopped.
            </p>
          </div>
        </div>

        <div className="auth-card auth-enter-card">
          <div className="eyebrow">$ flowforge {mode}</div>
          <h1>{mode === "register" ? "Create account" : "Welcome back"}</h1>
          <p className="muted auth-card-sub">
            {mode === "register"
              ? "One account, your workflows, durable runs."
              : "Log in to your workflows and run history."}
          </p>
          {error && (
            <div className="error-box" role="alert">
              {error}
            </div>
          )}
          <form onSubmit={submit}>
            {mode === "register" && (
              <>
                <label htmlFor="name">Name</label>
                <input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" placeholder="Your name" />
              </>
            )}
            <label htmlFor="email">Email</label>
            <input id="email" type="email" required value={email} maxLength={254}
                   onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com" />
            <label htmlFor="password">Password {mode === "register" && <span>(min 8 characters)</span>}</label>
            <input id="password" type="password" required value={password} minLength={mode === "register" ? 8 : 1} maxLength={72}
                   onChange={(e) => setPassword(e.target.value)} placeholder="••••••••"
                   autoComplete={mode === "register" ? "new-password" : "current-password"} />
            <button className="btn auth-submit" disabled={busy} aria-busy={busy}>
              {busy ? "Please wait..." : mode === "register" ? "Create account" : "Log in"}
            </button>
            {busy && (
              <p className="auth-busy-hint" role="status">
                Waking the backend — free tier sleeps when idle, first request can take ~1 minute.
              </p>
            )}
          </form>
          <p className="muted auth-switch">
            {mode === "register" ? (
              <>Already have an account? <Link href="/login">Log in</Link></>
            ) : (
              <>New here? <Link href="/register">Create an account</Link></>
            )}
          </p>
        </div>
      </div>
    </section>
  );
}
