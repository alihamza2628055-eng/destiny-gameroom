import { NextRequest, NextResponse } from "next/server";
import {
  adminApiContext,
  adminDb,
  badRequest,
  logModeration,
  ok,
  readJsonBody,
} from "@/app/admin/_helpers";
import { createServerSupabase } from "@/lib/supabase-server";

/**
 * POST /api/admin/messages — admin messaging actions. Admin only.
 *   { action: "reply", conversation_id, body }
 *       Inserts a message as the admin. If the conversation belongs to an
 *       open support ticket, the ticket moves to "pending".
 *   { action: "close" | "reopen", ticket_id }
 *       Sets support_tickets.status to closed / open.
 *   { action: "mark_read", conversation_id }
 *       Calls the mark_messages_read(p_conversation) RPC with the admin's
 *       own session (the RPC is keyed to auth.uid()).
 * Guest support messages are answered here too: the guest thread lives in
 * support_tickets + messages, and replies go through the normal flow.
 */
export async function POST(req: NextRequest) {
  const ctx = await adminApiContext();
  if (ctx instanceof NextResponse) return ctx;
  const { userId: adminId, service } = ctx;

  const body = await readJsonBody(req);
  if (!body) return badRequest("Expected a JSON body.");
  const action = body.action;

  if (action === "reply") {
    const conversationId =
      typeof body.conversation_id === "string" ? body.conversation_id : "";
    const text = typeof body.body === "string" ? body.body.trim() : "";
    if (!conversationId) return badRequest("conversation_id is required.");
    if (!text) return badRequest("Message text is required.");
    if (text.length > 5000) {
      return badRequest("Message must be 5000 characters or fewer.");
    }
    const { data: conv } = await service
      .from("conversations")
      .select("id")
      .eq("id", conversationId)
      .maybeSingle();
    if (!conv) {
      return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
    }
    const { error } = await service.from("messages").insert({
      conversation_id: conversationId,
      sender_id: adminId,
      body: text,
      message_type: "text",
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    // An admin reply moves an open support ticket to pending.
    const { data: ticket } = await service
      .from("support_tickets")
      .select("id, status")
      .eq("conversation_id", conversationId)
      .eq("status", "open")
      .maybeSingle();
    if (ticket) {
      await service
        .from("support_tickets")
        .update({ status: "pending" })
        .eq("id", ticket.id);
    }
    return ok();
  }

  if (action === "close" || action === "reopen") {
    const ticketId = typeof body.ticket_id === "string" ? body.ticket_id : "";
    if (!ticketId) return badRequest("ticket_id is required.");
    const { data: ticket, error: ticketError } = await service
      .from("support_tickets")
      .select("id, subject, status, user_id")
      .eq("id", ticketId)
      .maybeSingle();
    if (ticketError) {
      return NextResponse.json({ error: ticketError.message }, { status: 500 });
    }
    if (!ticket) {
      return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
    }
    const newStatus = action === "close" ? "closed" : "open";
    const { error } = await service
      .from("support_tickets")
      .update({ status: newStatus })
      .eq("id", ticketId);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    await logModeration(service, adminId, `ticket_${newStatus}`, {
      targetUserId: ticket.user_id,
      targetType: "support_ticket",
      details: { ticket_id: ticketId, subject: ticket.subject },
    });
    return ok({ status: newStatus });
  }

  if (action === "mark_read") {
    const conversationId =
      typeof body.conversation_id === "string" ? body.conversation_id : "";
    if (!conversationId) return badRequest("conversation_id is required.");
    // The RPC updates the caller's own conversation_members row, so it
    // must run on the session client (auth.uid() = the admin), not the
    // service client. Ensure the admin has a membership row first.
    await service
      .from("conversation_members")
      .upsert(
        { conversation_id: conversationId, user_id: adminId, role: "admin" },
        { onConflict: "conversation_id,user_id" },
      );
    const sessionClient = await createServerSupabase();
    if (!sessionClient) {
      return NextResponse.json(
        { error: "Supabase is not configured" },
        { status: 503 },
      );
    }
    const { error } = await adminDb(sessionClient).rpc("mark_messages_read", {
      p_conversation: conversationId,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return ok();
  }

  return badRequest("action must be reply, close, reopen or mark_read.");
}
