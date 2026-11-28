"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Send } from "lucide-react";
import { Avatar, Badge, Button, Card, Textarea } from "@/components/ui";
import { fmtDate } from "../../_format";
import type { Message, Profile, SupportTicket } from "@/lib/types";

async function postMessages(body: Record<string, unknown>) {
  const res = await fetch("/api/admin/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data: unknown = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      data && typeof data === "object" && "error" in data
        ? String((data as { error: unknown }).error)
        : `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return data;
}

export default function ThreadView({
  conversationId,
  conversationType,
  messages,
  profiles,
  adminId,
  ticket,
}: {
  conversationId: string;
  conversationType: "direct" | "support";
  messages: Message[];
  profiles: Record<string, Profile>;
  adminId: string;
  ticket: SupportTicket | null;
}) {
  const router = useRouter();
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function sendReply() {
    const text = reply.trim();
    if (!text) return;
    setError(null);
    setBusy(true);
    try {
      await postMessages({ action: "reply", conversation_id: conversationId, body: text });
      setReply("");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send the reply");
    } finally {
      setBusy(false);
    }
  }

  async function setTicketStatus(action: "close" | "reopen") {
    if (!ticket) return;
    setError(null);
    setBusy(true);
    try {
      await postMessages({ action, ticket_id: ticket.id });
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update the ticket");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {ticket && (
        <Card className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm">
            <p className="font-semibold text-cream">
              Support ticket: {ticket.subject}
            </p>
            <p className="text-muted">
              Status: <Badge variant={ticket.status === "open" ? "red" : ticket.status === "closed" ? "muted" : "green"}>{ticket.status}</Badge>
              {ticket.guest_name ? ` · Guest: ${ticket.guest_name}` : ""}
              {ticket.guest_email ? ` (${ticket.guest_email})` : ""}
              {ticket.priority ? ` · Priority: ${ticket.priority}` : ""}
            </p>
          </div>
          {ticket.status === "closed" ? (
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => void setTicketStatus("reopen")}
            >
              Reopen ticket
            </Button>
          ) : (
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => void setTicketStatus("close")}
            >
              Close ticket
            </Button>
          )}
        </Card>
      )}

      {error && (
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      <Card>
        {messages.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted">
            No messages in this conversation yet.
          </p>
        ) : (
          <ul className="flex flex-col gap-4">
            {messages.map((m) => {
              const sender = profiles[m.sender_id];
              const isAdminMsg = m.sender_id === adminId;
              return (
                <li key={m.id} className="flex items-start gap-3">
                  <Avatar
                    src={sender?.avatar_url}
                    emoji={sender?.avatar_emoji}
                    name={sender?.username ?? sender?.full_name}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-semibold text-cream">
                        {sender?.username ?? sender?.full_name ?? "Unknown"}
                      </span>
                      {isAdminMsg && <Badge variant="gold">admin</Badge>}
                      {m.message_type !== "text" && (
                        <Badge variant="muted">{m.message_type}</Badge>
                      )}
                      <span className="text-xs text-muted">
                        {fmtDate(m.created_at)}
                      </span>
                    </p>
                    <p className="mt-1 text-sm whitespace-pre-wrap text-cream/90">
                      {m.body}
                    </p>
                    {m.attachment_url && (
                      <p className="mt-1 text-xs text-muted">
                        Attachment: {m.attachment_url}
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-gold">
          Reply as admin
          {conversationType === "support" ? " (support thread)" : ""}
        </p>
        <div className="flex flex-col gap-2">
          <Textarea
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            placeholder="Write a reply…"
            rows={3}
            maxLength={5000}
            disabled={busy}
          />
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-muted">
              {reply.length}/5000 · Sending replies to an open support ticket
              moves it to pending.
            </p>
            <Button
              disabled={busy || reply.trim() === ""}
              loading={busy}
              onClick={() => void sendReply()}
            >
              <Send size={15} /> Send reply
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
