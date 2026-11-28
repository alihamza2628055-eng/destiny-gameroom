import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Card, EmptyState } from "@/components/ui";
import {
  adminDb,
  getAdminAccess,
  getService,
} from "../../_helpers";
import { createServerSupabase } from "@/lib/supabase-server";
import ThreadView from "./ThreadView";
import type { Message, Profile, SupportTicket } from "@/lib/types";

/**
 * Thread view. Marks the conversation read for the admin (via the
 * mark_messages_read RPC on the admin's own session) and ensures the admin
 * has a membership row so the RPC has something to update.
 */
export default async function AdminThreadPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const access = await getAdminAccess();
  const service = getService();
  if (!service || access.status !== "ok") {
    return (
      <Card>
        <EmptyState
          title="Could not load this conversation"
          text="The admin session or database connection is unavailable."
        />
      </Card>
    );
  }

  const { data: conversation } = await service
    .from("conversations")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (!conversation) notFound();

  const [{ data: messages }, { data: memberRows }, { data: tickets }] =
    await Promise.all([
      service
        .from("messages")
        .select("*")
        .eq("conversation_id", id)
        .is("deleted_at", null)
        .order("created_at", { ascending: true })
        .limit(200),
      service
        .from("conversation_members")
        .select("user_id")
        .eq("conversation_id", id),
      service
        .from("support_tickets")
        .select("*")
        .eq("conversation_id", id)
        .order("created_at", { ascending: false })
        .limit(1),
    ]);

  const senderIds = [...new Set((messages ?? []).map((m) => m.sender_id))];
  const memberIds = (memberRows ?? []).map((r) => r.user_id);
  const allIds = [...new Set([...senderIds, ...memberIds])];
  const { data: profiles } =
    allIds.length > 0
      ? await service.from("profiles").select("*").in("id", allIds)
      : { data: [] as Profile[] };
  const profileById = new Map(
    ((profiles ?? []) as Profile[]).map((p) => [p.id, p]),
  );

  const ticket = (tickets ?? [])[0] as SupportTicket | undefined;

  // Ensure the admin is a member, then mark read via the RPC on the
  // admin's session client (the RPC is keyed to auth.uid()).
  await service.from("conversation_members").upsert(
    { conversation_id: id, user_id: access.userId, role: "admin" },
    { onConflict: "conversation_id,user_id" },
  );
  const sessionClient = await createServerSupabase();
  if (sessionClient) {
    await adminDb(sessionClient).rpc("mark_messages_read", {
      p_conversation: id,
    });
  }

  const participantNames = memberIds
    .map((uid) => profileById.get(uid))
    .filter((p): p is Profile => Boolean(p))
    .map((p) => p.username ?? p.full_name ?? "—");
  const title =
    conversation.type === "support"
      ? ticket?.subject ?? "Support thread"
      : conversation.title ||
        participantNames.join(", ") ||
        "Conversation";

  return (
    <div className="flex flex-col gap-4">
      <Link
        href="/admin/messages"
        className="inline-flex w-fit items-center gap-1.5 text-sm text-gold hover:underline"
      >
        <ArrowLeft size={15} /> All conversations
      </Link>
      <div>
        <h2 className="font-display text-xl font-bold text-cream">{title}</h2>
        <p className="text-sm text-muted">
          {conversation.type === "support"
            ? `Support thread${ticket ? ` · ticket ${ticket.status}` : ""}${
                ticket?.guest_name
                  ? ` · guest ${ticket.guest_name}${ticket.guest_email ? ` (${ticket.guest_email})` : ""}`
                  : ""
              }`
            : `Direct conversation · ${participantNames.join(", ") || "no participants"}`}
        </p>
      </div>
      <ThreadView
        conversationId={id}
        conversationType={conversation.type}
        messages={(messages ?? []) as Message[]}
        profiles={Object.fromEntries(profileById)}
        adminId={access.userId}
        ticket={ticket ?? null}
      />
    </div>
  );
}
