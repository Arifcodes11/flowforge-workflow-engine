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
        <Link href="/" className="logo" aria-label="FlowForge home"><span className="logo-mark">F</span> FlowForge</Link>
        <nav className="nav-links">
          <a href="/#playground" className="nav-anchor">Playground</a>
          <a href="/#durability" className="nav-anchor">Durability</a>
          <a href="/#features" className="nav-anchor">Features</a>
          <Link href="/manual" className="nav-anchor nav-manual">Manual</Link>
          {loggedIn ? (
            <>
              <Link href="/dashboard" className="btn btn-sm">Dashboard</Link>
              <button
              className="btn btn-ghost btn-sm"
              onClick={() => { setToken(null); window.location.href = "/"; }}
            >
                Log out
              </button>
            </>
          ) : (
            <>
              <Link href="/login" className="nav-anchor">Log in</Link>
              <Link href="/register" className="btn btn-sm">Get started</Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
