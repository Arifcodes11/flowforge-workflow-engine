"use client";

import { useEffect } from "react";
import { API_URL } from "@/lib/api";

/**
 * The backend runs on Render's free tier, which sleeps when idle and can
 * take ~1-2 minutes to wake. Fire one health check as soon as any page
 * loads so the server wakes while the visitor is still scrolling the
 * landing page, instead of making them wait at the login form.
 *
 * Fire-and-forget: no-cors (we never read the response), once per tab
 * session, errors ignored. This only wakes the server on a real visit;
 * it is not a keep-alive pinger.
 */
export default function BackendWarmup() {
  useEffect(() => {
    try {
      if (sessionStorage.getItem("flowforge-warmup")) return;
      sessionStorage.setItem("flowforge-warmup", "1");
    } catch {
      // Private mode etc. - warming up anyway is harmless.
    }
    fetch(`${API_URL}/actuator/health`, { mode: "no-cors", cache: "no-store" }).catch(
      () => {},
    );
  }, []);

  return null;
}
