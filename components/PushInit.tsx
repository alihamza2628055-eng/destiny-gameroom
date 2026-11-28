"use client";

import { useEffect } from "react";
import { isSupabaseConfigured } from "@/lib/supabase";

/**
 * Registers the service worker on mount so push notifications can arrive.
 * Does NOT request notification permission: permission is only requested
 * after a user gesture (the Enable toggle on /notifications).
 * Another phase wires this into app/layout.tsx; this component only exports.
 */
export default function PushInit() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator)) return;
    if (!isSupabaseConfigured()) return;

    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Registration failure is non-fatal; the /notifications page surfaces
      // the push state and any configuration problem to the user.
    });
  }, []);

  return null;
}
