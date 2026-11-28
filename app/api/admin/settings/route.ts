import { NextRequest, NextResponse } from "next/server";
import {
  adminApiContext,
  adminDb,
  badRequest,
  logModeration,
  ok,
  readJsonBody,
} from "@/app/admin/_helpers";
import type { Json } from "@/lib/types";

/**
 * POST /api/admin/settings
 *
 * 1) Save settings (any admin):
 *    { settings: { app_name: string, tagline: string, support_email: string,
 *                  registration_open: boolean, require_email_verification: boolean,
 *                  notifications_enabled: boolean, maintenance_mode: boolean,
 *                  theme: { gold: "#…", navy: "#…" } } }
 *    Only the allow-listed keys are written, as upserts on settings(key, value).
 *
 * 2) Admin accounts (super-admin only):
 *    { action: "grant_admin", username }
 *    { action: "revoke_admin", user_id }
 *    { action: "set_super_admin", user_id }   (promote to super-admin)
 *    { action: "set_admin", user_id }         (demote super-admin to admin)
 *    Changing your own role is blocked, and the last super-admin cannot be
 *    revoked or demoted.
 *
 * NOTE: the `settings` table is not in the shared Database type (owned by
 * another phase), so this route uses the admin-extended client from
 * ./_helpers. If the table has not been provisioned yet, saves fail with a
 * clear 500 error instead of silently succeeding.
 */

const SETTING_KEYS = [
  "app_name",
  "tagline",
  "support_email",
  "registration_open",
  "require_email_verification",
  "notifications_enabled",
  "maintenance_mode",
  "theme",
] as const;

function isHexColor(v: unknown): v is string {
  return typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v);
}

export async function POST(req: NextRequest) {
  const ctx = await adminApiContext();
  if (ctx instanceof NextResponse) return ctx;
  const { userId: adminId, service, isSuper } = ctx;

  const body = await readJsonBody(req);
  if (!body) return badRequest("Expected a JSON body.");

  // ---- Admin account actions (super-admin only) ----
  if (typeof body.action === "string") {
    if (!isSuper) {
      return NextResponse.json(
        { error: "Only a super-admin can manage admin accounts." },
        { status: 403 },
      );
    }
    const action = body.action;

    if (action === "grant_admin") {
      const username =
        typeof body.username === "string" ? body.username.trim() : "";
      if (!username) return badRequest("username is required.");
      const { data: target, error: lookupError } = await service
        .from("profiles")
        .select("id, username, role")
        .ilike("username", username)
        .maybeSingle();
      if (lookupError) {
        return NextResponse.json({ error: lookupError.message }, { status: 500 });
      }
      if (!target) {
        return NextResponse.json(
          { error: `No player found with username "${username}".` },
          { status: 404 },
        );
      }
      if (target.id === adminId) {
        return badRequest("You cannot change your own role.");
      }
      if (target.role !== "customer") {
        return badRequest(`@${target.username} is already ${target.role}.`);
      }
      const { error: insertError } = await service
        .from("admin_users")
        .insert({ user_id: target.id, role: "admin", granted_by: adminId });
      if (insertError) {
        return NextResponse.json({ error: insertError.message }, { status: 500 });
      }
      const { error: roleError } = await service
        .from("profiles")
        .update({ role: "admin" })
        .eq("id", target.id);
      if (roleError) {
        return NextResponse.json({ error: roleError.message }, { status: 500 });
      }
      await logModeration(service, adminId, "admin_grant", {
        targetUserId: target.id,
        targetType: "admin_user",
        details: { username: target.username, role: "admin" },
      });
      return ok();
    }

    const userId = typeof body.user_id === "string" ? body.user_id : "";
    if (!userId) return badRequest("user_id is required.");
    if (userId === adminId) {
      return badRequest("You cannot change your own role.");
    }
    const { data: target, error: targetError } = await service
      .from("profiles")
      .select("id, username, role")
      .eq("id", userId)
      .maybeSingle();
    if (targetError) {
      return NextResponse.json({ error: targetError.message }, { status: 500 });
    }
    if (!target) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    if (action === "revoke_admin") {
      if (target.role === "customer") {
        return badRequest(`@${target.username ?? userId} is not an admin.`);
      }
      if (target.role === "super_admin") {
        const { count } = await service
          .from("profiles")
          .select("id", { count: "exact", head: true })
          .eq("role", "super_admin");
        if ((count ?? 0) <= 1) {
          return badRequest(
            "Cannot revoke the last super-admin. Promote another super-admin first.",
          );
        }
      }
      await service.from("admin_users").delete().eq("user_id", userId);
      const { error } = await service
        .from("profiles")
        .update({ role: "customer" })
        .eq("id", userId);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      await logModeration(service, adminId, "admin_revoke", {
        targetUserId: userId,
        targetType: "admin_user",
        details: { username: target.username, from: target.role },
      });
      return ok();
    }

    if (action === "set_super_admin" || action === "set_admin") {
      const newRole = action === "set_super_admin" ? "super_admin" : "admin";
      if (target.role === "customer") {
        return badRequest(
          `@${target.username ?? userId} is not an admin. Grant admin first.`,
        );
      }
      if (target.role === newRole) {
        return badRequest(`@${target.username ?? userId} is already ${newRole}.`);
      }
      if (target.role === "super_admin" && newRole === "admin") {
        const { count } = await service
          .from("profiles")
          .select("id", { count: "exact", head: true })
          .eq("role", "super_admin");
        if ((count ?? 0) <= 1) {
          return badRequest(
            "Cannot demote the last super-admin. Promote another super-admin first.",
          );
        }
      }
      const { error: upsertError } = await service
        .from("admin_users")
        .upsert(
          { user_id: userId, role: newRole, granted_by: adminId },
          { onConflict: "user_id" },
        );
      if (upsertError) {
        return NextResponse.json({ error: upsertError.message }, { status: 500 });
      }
      const { error } = await service
        .from("profiles")
        .update({ role: newRole })
        .eq("id", userId);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      await logModeration(service, adminId, "admin_role_change", {
        targetUserId: userId,
        targetType: "admin_user",
        details: { username: target.username, from: target.role, to: newRole },
      });
      return ok();
    }

    return badRequest(
      "action must be grant_admin, revoke_admin, set_super_admin or set_admin.",
    );
  }

  // ---- Save settings (any admin) ----
  const settings = body.settings;
  if (!settings || typeof settings !== "object" || Array.isArray(settings)) {
    return badRequest("Pass { settings: { … } } or { action: … }.");
  }
  const entries = SETTING_KEYS.filter((k) => k in settings).map((key) => {
    const value: unknown = (settings as Record<string, unknown>)[key];
    switch (key) {
      case "app_name":
      case "tagline":
      case "support_email": {
        if (typeof value !== "string" || value.trim() === "") {
          throw new Error(`${key} must be a non-empty string.`);
        }
        return { key, value: value.trim() as Json };
      }
      case "registration_open":
      case "require_email_verification":
      case "notifications_enabled":
      case "maintenance_mode": {
        if (typeof value !== "boolean") {
          throw new Error(`${key} must be true or false.`);
        }
        return { key, value: value as Json };
      }
      case "theme": {
        if (!value || typeof value !== "object" || Array.isArray(value)) {
          throw new Error("theme must be an object { gold, navy }.");
        }
        const theme = value as Record<string, unknown>;
        if (!isHexColor(theme.gold) || !isHexColor(theme.navy)) {
          throw new Error("theme.gold and theme.navy must be #RRGGBB hex colors.");
        }
        return { key, value: { gold: theme.gold, navy: theme.navy } as Json };
      }
      default:
        throw new Error(`Unsupported setting: ${key}.`);
    }
  });

  if (entries.length === 0) {
    return badRequest("No recognized settings keys in the request.");
  }

  const db = adminDb(service);
  const { error } = await db
    .from("settings")
    .upsert(entries, { onConflict: "key" });
  if (error) {
    return NextResponse.json(
      {
        error: `Could not save settings: ${error.message}. The settings table may not be provisioned yet.`,
      },
      { status: 500 },
    );
  }
  await logModeration(service, adminId, "settings_update", {
    targetType: "settings",
    details: { keys: entries.map((e) => e.key) },
  });
  return ok();
}
