"use client";

import { useEffect } from "react";
import { getBrowserSupabase } from "@/lib/supabase";

/**
 * Presence heartbeat: while a user is signed in, refreshes
 * profiles.last_seen_at once on mount and every 60 seconds.
 * Exported for wiring into app/layout.tsx by another agent.
 */
export default function PresenceHeartbeat() {
  useEffect(() => {
    const client = getBrowserSupabase();
    if (!client) return;

    let cancelled = false;

    async function beat(
      sb: NonNullable<ReturnType<typeof getBrowserSupabase>>,
    ) {
      const {
        data: { user },
      } = await sb.auth.getUser();
      if (cancelled || !user) return;
      await sb
        .from("profiles")
        .update({ last_seen_at: new Date().toISOString() })
        .eq("id", user.id);
    }

    void beat(client);
    const timer = window.setInterval(() => void beat(client), 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  return null;
}
