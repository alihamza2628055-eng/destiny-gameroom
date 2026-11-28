import { NextResponse } from "next/server";
import { createServiceSupabase } from "@/lib/supabase-server";
import { clientIp, jsonError, rateLimited } from "../_shared";

/**
 * POST /api/support/guest/lookup — look up a guest ticket + its messages.
 * Body: { token }. Rate limit: 20 requests/hour per IP.
 * Only the ticket's own fields and its conversation's messages are returned;
 * no other ticket is ever exposed.
 */
export async function POST(req: Request) {
  if (rateLimited(clientIp(req), 20, 60 * 60 * 1000)) {
    return jsonError("Too many requests. Please try again later.", 429);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Invalid JSON body.", 400);
  }
  const token = (body as Record<string, unknown> | null)?.token;
  if (typeof token !== "string" || token.trim() === "") {
    return jsonError("A follow-up code is required.", 400);
  }

  const service = createServiceSupabase();
  if (!service) {
    return jsonError("Support is not configured yet. Please try later.", 503);
  }

  const { data: ticket } = await service
    .from("support_tickets")
    .select("id, guest_name, guest_email, subject, status, conversation_id, created_at")
    .eq("guest_token", token.trim())
    .maybeSingle();
  if (!ticket || !ticket.conversation_id) {
    return jsonError("No support request matches that code.", 404);
  }

  const { data: messages, error: msgErr } = await service
    .from("messages")
    .select("id, sender_id, body, message_type, created_at")
    .eq("conversation_id", ticket.conversation_id)
    .is("deleted_at", null)
    .order("created_at", { ascending: true });
  if (msgErr) {
    return jsonError(msgErr.message, 500);
  }

  return NextResponse.json({ ticket, messages: messages ?? [] });
}
