import { NextResponse } from "next/server";
import { createServiceSupabase } from "@/lib/supabase-server";
import {
  EMAIL_RE,
  clientIp,
  jsonError,
  rateLimited,
} from "./_shared";

/**
 * POST /api/support/guest — create a guest support ticket.
 *
 * Body: { name, email, subject, message, website? (honeypot, must be empty) }
 * Rate limit: 5 requests/hour per IP.
 *
 * Sender workaround (see _shared.ts): messages.sender_id is NOT NULL and
 * references profiles, so the guest's first message is stored with
 * sender_id = the oldest admin's profile id and the body prefixed
 * "[Guest: name <email>] ". If no admin exists yet, returns 503.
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
  const { name, email, subject, message, website } = (body ?? {}) as Record<
    string,
    unknown
  >;

  // Honeypot: bots fill hidden fields; real users never see it.
  if (typeof website === "string" && website.trim() !== "") {
    return jsonError("Invalid submission.", 400);
  }
  if (typeof name !== "string" || name.trim().length < 2 || name.trim().length > 100) {
    return jsonError("Name must be between 2 and 100 characters.", 400);
  }
  if (typeof email !== "string" || !EMAIL_RE.test(email.trim()) || email.length > 254) {
    return jsonError("Please provide a valid email address.", 400);
  }
  if (typeof subject !== "string" || subject.trim().length < 3 || subject.trim().length > 200) {
    return jsonError("Subject must be between 3 and 200 characters.", 400);
  }
  if (typeof message !== "string" || message.trim().length < 1 || message.trim().length > 5000) {
    return jsonError("Message must be between 1 and 5000 characters.", 400);
  }

  const service = createServiceSupabase();
  if (!service) {
    return jsonError("Support is not configured yet. Please try later.", 503);
  }

  // Oldest admin: admin_users first, then profiles.role.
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
    return jsonError(
      "Support is not set up yet. Please try again later.",
      503,
    );
  }

  const cleanName = name.trim();
  const cleanEmail = email.trim();
  const cleanSubject = subject.trim();
  const cleanMessage = message.trim();
  const guestToken = crypto.randomUUID();

  const { data: conv, error: convErr } = await service
    .from("conversations")
    .insert({ type: "support", title: cleanSubject })
    .select("id")
    .single();
  if (convErr || !conv) {
    return jsonError(convErr?.message ?? "Could not create the conversation.", 500);
  }

  const { data: ticket, error: ticketErr } = await service
    .from("support_tickets")
    .insert({
      user_id: null,
      guest_email: cleanEmail,
      guest_name: cleanName,
      guest_token: guestToken,
      subject: cleanSubject,
      status: "open",
      priority: "normal",
      conversation_id: conv.id,
    })
    .select("id")
    .single();
  if (ticketErr || !ticket) {
    return jsonError(ticketErr?.message ?? "Could not create the ticket.", 500);
  }

  const { error: msgErr } = await service.from("messages").insert({
    conversation_id: conv.id,
    sender_id: adminId,
    body: `[Guest: ${cleanName} <${cleanEmail}>] ${cleanMessage}`,
    message_type: "text",
  });
  if (msgErr) {
    return jsonError(msgErr.message, 500);
  }

  return NextResponse.json(
    { guest_token: guestToken, ticket_id: ticket.id },
    { status: 201 },
  );
}
