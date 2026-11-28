import "server-only";

import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  createServerSupabase,
  createServiceSupabase,
  isAdmin,
  isSuperAdmin,
} from "@/lib/supabase-server";
import type { Database, Json, Profile } from "@/lib/types";

export { fmtDate, isOnline, timeAgo } from "./_format";

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

/** Row shape of the `settings` table (key text PK, value jsonb). */
export type SettingsRow = { key: string; value: Json };

/**
 * The shared `Database` type does not include the `settings` table or the
 * `get_unread_count()` / `mark_messages_read()` RPCs, and those shared files
 * are owned by other phases, so the admin area extends the type locally.
 * This is a type-level cast only; it changes no runtime behaviour.
 */
export type AdminDatabase = {
  public: {
    Tables: Database["public"]["Tables"] & {
      settings: {
        Row: SettingsRow;
        Insert: SettingsRow;
        Update: { key?: string; value?: Json };
        Relationships: [];
      };
    };
    Views: Database["public"]["Views"];
    Functions: {
      get_unread_count: { Args: Record<string, never>; Returns: number };
      mark_messages_read: {
        Args: { p_conversation: string };
        Returns: void;
      };
    };
    Enums: Database["public"]["Enums"];
    CompositeTypes: Database["public"]["CompositeTypes"];
  };
};

/** Cast any Supabase client (service or session) to the admin-extended type. */
export function adminDb(
  client: SupabaseClient<Database>,
): SupabaseClient<AdminDatabase> {
  return client as unknown as SupabaseClient<AdminDatabase>;
}

/* ------------------------------------------------------------------ */
/* Access checks (server only)                                         */
/* ------------------------------------------------------------------ */

export type AdminAccess =
  | { status: "no-session" }
  | { status: "forbidden"; userId: string; email: string | null }
  | {
      status: "ok";
      userId: string;
      profile: Profile | null;
      isSuper: boolean;
    };

/** Resolve the caller's admin access for Server Components / layouts. */
export async function getAdminAccess(): Promise<AdminAccess> {
  const supabase = await createServerSupabase();
  if (!supabase) return { status: "no-session" };
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { status: "no-session" };
  if (!(await isAdmin(user.id))) {
    return { status: "forbidden", userId: user.id, email: user.email ?? null };
  }
  const service = createServiceSupabase();
  const profile = service
    ? ((await service
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .maybeSingle()).data as Profile | null)
    : null;
  return {
    status: "ok",
    userId: user.id,
    profile,
    isSuper: await isSuperAdmin(user.id),
  };
}

export type AdminApiContext = {
  userId: string;
  service: SupabaseClient<Database>;
  isSuper: boolean;
};

/**
 * Authenticate + authorize a Route Handler caller.
 * Returns a NextResponse error when access is denied, otherwise the context
 * (service client + super-admin flag). Callers do:
 *   const ctx = await adminApiContext();
 *   if (ctx instanceof NextResponse) return ctx;
 */
export async function adminApiContext(
  superOnly = false,
): Promise<AdminApiContext | NextResponse> {
  const supabase = await createServerSupabase();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase is not configured" },
      { status: 503 },
    );
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }
  const service = createServiceSupabase();
  if (!service) {
    return NextResponse.json(
      { error: "Server is not configured" },
      { status: 503 },
    );
  }
  if (!(await isAdmin(user.id))) {
    return NextResponse.json(
      { error: "Admin access required" },
      { status: 403 },
    );
  }
  const isSuper = await isSuperAdmin(user.id);
  if (superOnly && !isSuper) {
    return NextResponse.json(
      { error: "Super-admin access required" },
      { status: 403 },
    );
  }
  return { userId: user.id, service, isSuper };
}

/** Service client or null (renders a "not configured" state, never throws). */
export function getService(): SupabaseClient<Database> | null {
  return createServiceSupabase();
}

/* ------------------------------------------------------------------ */
/* Shared helpers                                                      */
/* ------------------------------------------------------------------ */

/** Insert a moderation_logs row. Failures are swallowed (audit is best-effort). */
export async function logModeration(
  service: SupabaseClient<Database>,
  adminId: string,
  action: string,
  opts?: {
    targetUserId?: string | null;
    targetType?: string | null;
    details?: Json | null;
  },
): Promise<void> {
  try {
    await service.from("moderation_logs").insert({
      admin_id: adminId,
      action,
      target_user_id: opts?.targetUserId ?? null,
      target_type: opts?.targetType ?? null,
      details: opts?.details ?? null,
    });
  } catch {
    // Audit logging must never break the action it records.
  }
}

/** Escape `%`, `_` and `\` inside a user-supplied ilike pattern. */
export function escapeIlike(input: string): string {
  return input.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

/* (fmtDate / isOnline / timeAgo live in ./_format and are re-exported above.) */

/**
 * Per-conversation unread counts for an admin triage view.
 * A message counts as unread when it was sent by a non-admin and there is
 * no later message from an admin in the same conversation. (Admins are not
 * members of most conversations, so the per-user last_read_at watermark
 * does not apply; the "after the last admin reply" heuristic is what
 * support triage actually needs.)
 */
export async function unreadCountsForConversations(
  service: SupabaseClient<Database>,
  conversationIds: string[],
  adminIds: Set<string>,
): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (conversationIds.length === 0) return counts;
  const { data } = await service
    .from("messages")
    .select("conversation_id, sender_id, created_at")
    .in("conversation_id", conversationIds)
    .is("deleted_at", null)
    .order("created_at", { ascending: true })
    .limit(2000);
  if (!data) return counts;

  const lastAdminAt = new Map<string, number>();
  const nonAdminAt = new Map<string, number[]>();
  for (const m of data) {
    const t = new Date(m.created_at).getTime();
    if (adminIds.has(m.sender_id)) {
      lastAdminAt.set(m.conversation_id, t);
    } else {
      const list = nonAdminAt.get(m.conversation_id) ?? [];
      list.push(t);
      nonAdminAt.set(m.conversation_id, list);
    }
  }
  for (const [convId, times] of nonAdminAt) {
    const after = lastAdminAt.get(convId) ?? 0;
    const n = times.filter((t) => t > after).length;
    if (n > 0) counts.set(convId, n);
  }
  return counts;
}

/** Ids of every admin / super-admin profile (used by the unread heuristic). */
export async function getAdminIds(
  service: SupabaseClient<Database>,
): Promise<Set<string>> {
  const { data } = await service
    .from("profiles")
    .select("id")
    .in("role", ["admin", "super_admin"]);
  return new Set((data ?? []).map((p) => p.id));
}

/** Parse a JSON request body, returning null when the body is not JSON. */
export async function readJsonBody(
  req: Request,
): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await req.json();
    if (body && typeof body === "object" && !Array.isArray(body)) {
      return body as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

export function badRequest(message: string): NextResponse {
  return NextResponse.json({ error: message }, { status: 400 });
}

export function ok(data: Record<string, unknown> = {}): NextResponse {
  return NextResponse.json({ ok: true, ...data });
}
