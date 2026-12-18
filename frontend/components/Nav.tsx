"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getToken, setToken } from "@/lib/api";

export default function Nav() {
  const [loggedIn, setLoggedIn] = useState(false);
  useEffect(() => setLoggedIn(Boolean(getToken())), []);

  return (
    <header className="nav">
      <div className="nav-inner">
        <Link href="/" className="logo">flow<span>forge</span>_</Link>
        <nav className="nav-links">
          <Link href="/dashboard" className="btn btn-ghost btn-sm">Dashboard</Link>
          {loggedIn ? (
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => { setToken(null); window.location.href = "/"; }}
            >
              Log out
            </button>
          ) : (
            <>
              <Link href="/login" className="btn btn-ghost btn-sm">Log in</Link>
              <Link href="/register" className="btn btn-sm">Get started</Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
