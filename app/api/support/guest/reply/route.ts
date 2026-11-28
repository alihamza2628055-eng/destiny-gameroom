import { NextResponse } from "next/server";
import { createServiceSupabase } from "@/lib/supabase-server";
import { clientIp, jsonError, rateLimited } from "../_shared";

/**
 * POST /api/support/guest/reply — guest follow-up message on their ticket.
 * Body: { token, body }. Rate limit: 5 requests/hour per IP.
 *
 * Sender workaround (see _shared.ts): messages.sender_id is NOT NULL and
 * references profiles, so the guest's follow-up is stored with sender_id =
 * the oldest admin's profile id and the body prefixed "[Guest] ". Admins
 * must read the prefix to tell guest text apart from their own replies.
 * Closed tickets cannot receive follow-ups.
 */
export async function POST(req: Request) {
  if (rateLimited(clientIp(req), 5, 60 * 60 * 1000)) {
    return jsonError("Too many requests. Please try again later.", 429);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Invalid JSON body.", 400);
  }
  const { token, body: text } = (body ?? {}) as Record<string, unknown>;
  if (typeof token !== "string" || token.trim() === "") {
    return jsonError("A follow-up code is required.", 400);
  }
  if (typeof text !== "string" || text.trim().length < 1 || text.trim().length > 5000) {
    return jsonError("Message must be between 1 and 5000 characters.", 400);
  }

  const service = createServiceSupabase();
  if (!service) {
    return jsonError("Support is not configured yet. Please try later.", 503);
  }

  const { data: ticket } = await service
    .from("support_tickets")
    .select("id, status, conversation_id")
    .eq("guest_token", token.trim())
    .maybeSingle();
  if (!ticket || !ticket.conversation_id) {
    return jsonError("No support request matches that code.", 404);
  }
  if (ticket.status === "closed") {
    return jsonError("This request is closed. Please open a new request.", 400);
  }

  let adminId: string | null = null;
  const { data: adminRow } = await service
    .from("admin_users")
    .select("user_id")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (adminRow) {
    adminId = adminRow.user_id;
  } else {
    const { data: profileRow } = await service
      .from("profiles")
      .select("id")
      .in("role", ["admin", "super_admin"])
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (profileRow) adminId = profileRow.id;
  }
  if (!adminId) {
    return jsonError("Support is not set up yet. Please try again later.", 503);
  }

  const { error: msgErr } = await service.from("messages").insert({
    conversation_id: ticket.conversation_id,
    sender_id: adminId,
    body: `[Guest] ${text.trim()}`,
    message_type: "text",
  });
  if (msgErr) {
    return jsonError(msgErr.message, 500);
  }

  return NextResponse.json({ ok: true });
}
