import { NextRequest, NextResponse } from "next/server";
import {
  adminApiContext,
  badRequest,
  escapeIlike,
  logModeration,
  ok,
  readJsonBody,
} from "@/app/admin/_helpers";

/**
 * GET /api/admin/players
 *   ?search=<username>  -> [{ id, username, full_name }] (max 10), for pickers.
 *   ?user_id=<uuid>     -> profile detail: devices, message/friend counts,
 *                          recent messages. Admin only.
 *
 * POST /api/admin/players
 *   { action: "suspend" | "restore", user_id }
 *   { action: "set_role", user_id, role: "customer" | "admin" | "super_admin" }
 *   set_role is super-admin only, cannot target yourself, and is logged.
 */
export async function GET(req: NextRequest) {
  const ctx = await adminApiContext();
  if (ctx instanceof NextResponse) return ctx;
  const { service } = ctx;

  const search = req.nextUrl.searchParams.get("search")?.trim();
  const userId = req.nextUrl.searchParams.get("user_id")?.trim();

  if (search) {
    const pattern = `%${escapeIlike(search)}%`;
    const { data, error } = await service
      .from("profiles")
      .select("id, username, full_name")
      .ilike("username", pattern)
      .order("username")
      .limit(10);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, users: data ?? [] });
  }

  if (userId) {
    const [
      { data: profile, error: profileError },
      { data: devices },
      { count: messageCount },
      { count: friendCount },
      { data: recentMessages },
    ] = await Promise.all([
      service.from("profiles").select("*").eq("id", userId).maybeSingle(),
      service
        .from("devices")
        .select("*")
        .eq("user_id", userId)
        .order("last_seen_at", { ascending: false }),
      service
        .from("messages")
        .select("id", { count: "exact", head: true })
        .eq("sender_id", userId),
      service
        .from("friendships")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId),
      service
        .from("messages")
        .select("id, body, created_at, conversation_id")
        .eq("sender_id", userId)
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .limit(10),
    ]);
    if (profileError) {
      return NextResponse.json({ error: profileError.message }, { status: 500 });
    }
    if (!profile) return NextResponse.json({ error: "Player not found" }, { status: 404 });
    return NextResponse.json({
      ok: true,
      profile,
      devices: devices ?? [],
      messageCount: messageCount ?? 0,
      friendCount: friendCount ?? 0,
      recentMessages: recentMessages ?? [],
    });
  }

  return badRequest("Pass ?search=<username> or ?user_id=<uuid>.");
}

export async function POST(req: NextRequest) {
  const ctx = await adminApiContext();
  if (ctx instanceof NextResponse) return ctx;
  const { userId: adminId, service, isSuper } = ctx;

  const body = await readJsonBody(req);
  if (!body) return badRequest("Expected a JSON body.");
  const action = body.action;
  const userId = typeof body.user_id === "string" ? body.user_id : "";

  if (action !== "suspend" && action !== "restore" && action !== "set_role") {
    return badRequest("action must be suspend, restore or set_role.");
  }
  if (!userId) return badRequest("user_id is required.");

  const { data: target, error: targetError } = await service
    .from("profiles")
    .select("id, username, role, status")
    .eq("id", userId)
    .maybeSingle();
  if (targetError) {
    return NextResponse.json({ error: targetError.message }, { status: 500 });
  }
  if (!target) return NextResponse.json({ error: "Player not found" }, { status: 404 });

  if (action === "set_role") {
    if (!isSuper) {
      return NextResponse.json(
        { error: "Only a super-admin can change roles." },
        { status: 403 },
      );
    }
    if (userId === adminId) {
      return badRequest("You cannot change your own role.");
    }
    const role = body.role;
    if (role !== "customer" && role !== "admin" && role !== "super_admin") {
      return badRequest("role must be customer, admin or super_admin.");
    }
    const { error } = await service
      .from("profiles")
      .update({ role })
      .eq("id", userId);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    // Keep admin_users in sync with the profile role.
    if (role === "customer") {
      await service.from("admin_users").delete().eq("user_id", userId);
    } else {
      await service
        .from("admin_users")
        .upsert(
          { user_id: userId, role, granted_by: adminId },
          { onConflict: "user_id" },
        );
    }
    await logModeration(service, adminId, "role_change", {
      targetUserId: userId,
      targetType: "profile",
      details: { from: target.role, to: role, username: target.username },
    });
    return ok();
  }

  const status = action === "suspend" ? "suspended" : "active";
  const { error } = await service
    .from("profiles")
    .update({ status })
    .eq("id", userId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await logModeration(service, adminId, action, {
    targetUserId: userId,
    targetType: "profile",
    details: { from: target.status, to: status, username: target.username },
  });
  return ok();
}
