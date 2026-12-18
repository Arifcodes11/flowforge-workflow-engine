"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, setToken, type AuthResponse } from "@/lib/api";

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
    <div className="auth-wrap">
      <div className="card">
        <div className="eyebrow">$ flowforge {mode}</div>
        <h1 style={{ margin: "0.4rem 0 0.2rem" }}>{mode === "register" ? "Create account" : "Welcome back"}</h1>
        <p className="muted" style={{ marginTop: 0 }}>
          {mode === "register"
            ? "One account, your workflows, durable runs."
            : "Log in to your workflows and run history."}
        </p>
        {error && <div className="error-box">{error}</div>}
        <form onSubmit={submit}>
          {mode === "register" && (
            <>
              <label htmlFor="name">Name</label>
              <input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" />
            </>
          )}
          <label htmlFor="email">Email</label>
          <input id="email" type="email" required value={email} maxLength={254}
                 onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          <label htmlFor="password">Password {mode === "register" && <span>(min 8 characters)</span>}</label>
          <input id="password" type="password" required value={password} minLength={mode === "register" ? 8 : 1} maxLength={72}
                 onChange={(e) => setPassword(e.target.value)}
                 autoComplete={mode === "register" ? "new-password" : "current-password"} />
          <button className="btn" style={{ width: "100%", justifyContent: "center", marginTop: "1.4rem" }} disabled={busy}>
            {busy ? "Please wait..." : mode === "register" ? "Create account" : "Log in"}
          </button>
        </form>
        <p className="muted" style={{ fontSize: "0.9rem" }}>
          {mode === "register" ? (
            <>Already have an account? <Link href="/login">Log in</Link></>
          ) : (
            <>New here? <Link href="/register">Create an account</Link></>
          )}
        </p>
      </div>
    </div>
  );
}
