"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, setToken, type AuthResponse } from "@/lib/api";
import Hero3D from "@/components/landing/Hero3D";

type Mode = "login" | "register";

export default function AuthForm({ mode: initialMode }: { mode: Mode }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isRegister = mode === "register";

  useEffect(() => {
    const onPop = () => {
      if (window.location.pathname === "/register") setMode("register");
      else if (window.location.pathname === "/login") setMode("login");
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  function switchMode(next: Mode) {
    if (next === mode || busy) return;
    setError(null);
    setMode(next);
    window.history.pushState(null, "", next === "register" ? "/register" : "/login");
    document.title = next === "register" ? "Create account · FlowForge" : "Log in · FlowForge";
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api<AuthResponse>(`/api/auth/${mode}`, {
        method: "POST",
        body: JSON.stringify(isRegister ? { name, email, password } : { email, password }),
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
      <div className="auth-stage">
        <div className="auth-shell">
          <div className="auth-visual" aria-hidden="true">
            <Hero3D />
            <span className="lp-pill lp-pill-trigger auth-pill auth-pill-a">webhook</span>
            <span className="lp-pill lp-pill-action auth-pill auth-pill-b">send.email</span>
            <span className="lp-pill lp-pill-control auth-pill auth-pill-c">retry x3</span>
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

          <div className="auth-card">
            <div className="auth-form-inner">
              <div className="auth-toggle" role="tablist" aria-label="Login or sign up">
                <span className="auth-toggle-thumb" aria-hidden="true" />
                <button type="button" role="tab" aria-selected={!isRegister}
                        className={!isRegister ? "is-active" : ""} onClick={() => switchMode("login")}>
                  Log in
                </button>
                <button type="button" role="tab" aria-selected={isRegister}
                        className={isRegister ? "is-active" : ""} onClick={() => switchMode("register")}>
                  Sign up
                </button>
              </div>
              <div className="eyebrow">$ flowforge {mode}</div>
              <h1>{isRegister ? "Create account" : "Welcome back"}</h1>
              <p className="muted auth-card-sub">
                {isRegister
                  ? "One account, your workflows, durable runs."
                  : "Log in to your workflows and run history."}
              </p>
              {error && (
                <div className="error-box" role="alert">
                  {error}
                </div>
              )}
              <form onSubmit={submit}>
                <div className={`auth-name-field ${isRegister ? "is-open" : ""}`} aria-hidden={!isRegister}>
                  <div className="auth-name-inner">
                    <label htmlFor="name">Name</label>
                    <input id="name" value={name} onChange={(e) => setName(e.target.value)}
                           maxLength={80} autoComplete="name" placeholder="Your name"
                           tabIndex={isRegister ? 0 : -1} />
                  </div>
                </div>
                <label htmlFor="email">Email</label>
                <input id="email" type="email" required value={email} maxLength={254}
                       onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com" />
                <label htmlFor="password">Password {isRegister && <span>(min 8 characters)</span>}</label>
                <input id="password" type="password" required value={password}
                       minLength={isRegister ? 8 : 1} maxLength={72}
                       onChange={(e) => setPassword(e.target.value)} placeholder="••••••••"
                       autoComplete={isRegister ? "new-password" : "current-password"} />
                <button className="btn auth-submit" disabled={busy} aria-busy={busy}>
                  {busy ? "Please wait..." : isRegister ? "Create account" : "Log in"}
                </button>
                {busy && (
                  <p className="auth-busy-hint" role="status">
                    Waking the backend — free tier sleeps when idle, first request can take ~1 minute.
                  </p>
                )}
              </form>
              <p className="muted auth-switch">
                {isRegister ? (
                  <>Already have an account?{" "}
                    <a href="/login" onClick={(e) => { e.preventDefault(); switchMode("login"); }}>Log in</a></>
                ) : (
                  <>New here?{" "}
                    <a href="/register" onClick={(e) => { e.preventDefault(); switchMode("register"); }}>Create an account</a></>
                )}
              </p>
              <p className="auth-switch"><a href="/manual">New here? Read the user manual</a></p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
