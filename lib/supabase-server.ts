import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import type { Database } from "./types";

/**
 * Server Supabase client bound to the request cookies.
 * Works in Route Handlers and Server Components.
 * Returns null when Supabase is not configured.
 */
export async function createServerSupabase(): Promise<SupabaseClient<Database> | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;

  const cookieStore = await cookies();
  return createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        // setAll may throw when called from a Server Component render;
        // middleware refreshes the session in that case.
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Ignore: session refresh is handled by middleware.
        }
      },
    },
  });
}

/**
 * Service-role Supabase client. Bypasses RLS: server-only, never import
 * from client code. Returns null when the service key is not configured.
 */
export function createServiceSupabase(): SupabaseClient<Database> | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return createClient<Database>(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

/** True when the user is an admin or super admin (profiles.role or admin_users). */
export async function isAdmin(userId: string): Promise<boolean> {
  const service = createServiceSupabase();
  if (!service) return false;

  const [{ data: profile }, { data: adminRow }] = await Promise.all([
    service.from("profiles").select("role").eq("id", userId).maybeSingle(),
    service.from("admin_users").select("id").eq("user_id", userId).maybeSingle(),
  ]);

  return (
    profile?.role === "admin" ||
    profile?.role === "super_admin" ||
    Boolean(adminRow)
  );
}

/** True when the user is a super admin (profiles.role or admin_users). */
export async function isSuperAdmin(userId: string): Promise<boolean> {
  const service = createServiceSupabase();
  if (!service) return false;

  const [{ data: profile }, { data: adminRow }] = await Promise.all([
    service.from("profiles").select("role").eq("id", userId).maybeSingle(),
    service.from("admin_users").select("role").eq("user_id", userId).maybeSingle(),
  ]);

  return profile?.role === "super_admin" || adminRow?.role === "super_admin";
}
