"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LifeBuoy, Plus } from "lucide-react";
import { getBrowserSupabase } from "@/lib/supabase";
import type { SupportTicket } from "@/lib/types";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Modal,
  Spinner,
  Textarea,
} from "@/components/ui";
import ChatThread from "@/components/ChatThread";

const STATUS_VARIANT: Record<string, "gold" | "green" | "muted"> = {
  open: "gold",
  pending: "gold",
  closed: "muted",
};

/** Logged-in player support: own tickets + new request, thread via ChatThread. */
export default function SupportPage() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [configured, setConfigured] = useState(true);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [creating, setCreating] = useState(false);

  const [activeTicket, setActiveTicket] = useState<SupportTicket | null>(null);

  useEffect(() => {
    const sb = getBrowserSupabase();
    if (!sb) {
      setConfigured(false);
      setAuthChecked(true);
      setLoading(false);
      return;
    }
    sb.auth.getUser().then(({ data }) => {
      setUserId(data.user?.id ?? null);
      setAuthChecked(true);
    });
  }, []);

  const loadTickets = useCallback(async (uid: string) => {
    const sb = getBrowserSupabase();
    if (!sb) return;
    setLoading(true);
    const { data, error: err } = await sb
      .from("support_tickets")
      .select("*")
      .eq("user_id", uid)
      .order("created_at", { ascending: false });
    if (err) setError(err.message);
    else setTickets((data ?? []) as SupportTicket[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (userId) void loadTickets(userId);
  }, [userId, loadTickets]);

  async function createTicket(e: React.FormEvent) {
    e.preventDefault();
    const sb = getBrowserSupabase();
    if (!sb || !userId || creating) return;
    const cleanSubject = subject.trim();
    const cleanMessage = message.trim();
    if (cleanSubject.length < 3 || cleanMessage.length < 1) {
      setError("Please add a subject and describe your issue.");
      return;
    }
    setCreating(true);
    setError("");
    // 1. Support conversation (no admin member yet; an admin joins on reply).
    const { data: conv, error: convErr } = await sb
      .from("conversations")
      .insert({ type: "support", title: cleanSubject })
      .select("id")
      .single();
    if (convErr || !conv) {
      setError(convErr?.message ?? "Could not create the support conversation.");
      setCreating(false);
      return;
    }
    const { error: memErr } = await sb.from("conversation_members").insert({
      conversation_id: conv.id,
      user_id: userId,
      role: "customer",
    });
    if (memErr) {
      setError(memErr.message);
      setCreating(false);
      return;
    }
    // 2. Ticket linked to the conversation.
    const { data: ticket, error: ticketErr } = await sb
      .from("support_tickets")
      .insert({
        user_id: userId,
        subject: cleanSubject,
        status: "open",
        priority: "normal",
        conversation_id: conv.id,
      })
      .select("*")
      .single();
    if (ticketErr || !ticket) {
      setError(ticketErr?.message ?? "Could not create the ticket.");
      setCreating(false);
      return;
    }
    // 3. First message in the thread.
    const { error: msgErr } = await sb.from("messages").insert({
      conversation_id: conv.id,
      sender_id: userId,
      body: cleanMessage.slice(0, 5000),
      message_type: "text",
    });
    if (msgErr) setError(msgErr.message);
    setSubject("");
    setMessage("");
    setFormOpen(false);
    setNotice("Support request created. An admin will reply in this thread.");
    await loadTickets(userId);
    setActiveTicket(ticket as SupportTicket);
    setCreating(false);
  }

  if (!authChecked || loading) {
    return (
      <main className="mx-auto flex min-h-screen max-w-3xl items-center justify-center px-4">
        <Spinner />
      </main>
    );
  }

  if (!configured) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <Card>Set Supabase environment variables to use support.</Card>
      </main>
    );
  }

  if (!userId) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <Card>
          <EmptyState
            icon={<LifeBuoy size={32} />}
            title="Sign in for player support"
            text="Sign in to open a support request, or use guest support if you do not have an account."
            action={
              <div className="flex gap-2">
                <Button onClick={() => router.push("/")}>Go to sign in</Button>
                <Button variant="outline" onClick={() => router.push("/support/guest")}>
                  Guest support
                </Button>
              </div>
            }
          />
        </Card>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="font-display text-2xl font-bold text-cream">Support</h1>
        <Button onClick={() => setFormOpen(true)}>
          <Plus size={16} /> New support request
        </Button>
      </div>

      {error && (
        <p className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2 text-sm text-red-300">
          {error}
        </p>
      )}
      {notice && (
        <p className="mb-4 rounded-lg border border-gold/40 bg-gold/10 px-4 py-2 text-sm text-gold-light">
          {notice}
          <button onClick={() => setNotice("")} className="float-right">×</button>
        </p>
      )}

      <p className="mb-4 text-sm text-muted">
        Responses may take some time. Never share your password with anyone,
        including support staff.
      </p>

      {activeTicket?.conversation_id ? (
        <Card className="mb-6 flex h-[70vh] flex-col">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-cream">
              {activeTicket.subject}
            </h2>
            <Button variant="ghost" size="sm" onClick={() => setActiveTicket(null)}>
              Back to tickets
            </Button>
          </div>
          <div className="min-h-0 flex-1">
            <ChatThread
              conversationId={activeTicket.conversation_id}
              otherProfile={null}
              currentUserId={userId}
            />
          </div>
        </Card>
      ) : tickets.length === 0 ? (
        <Card>
          <EmptyState
            icon={<LifeBuoy size={32} />}
            title="No support requests yet"
            text="Open a request and our team will reply here."
            action={
              <Button onClick={() => setFormOpen(true)}>
                <Plus size={16} /> New support request
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="flex flex-col gap-2">
          {tickets.map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTicket(t)}
              className="flex items-center gap-3 rounded-xl border border-gold/20 bg-panel p-4 text-left transition hover:border-gold/50"
            >
              <LifeBuoy size={20} className="shrink-0 text-gold" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-cream">{t.subject}</p>
                <p className="text-xs text-muted">
                  {new Date(t.created_at).toLocaleString()}
                </p>
              </div>
              <Badge variant={STATUS_VARIANT[t.status] ?? "muted"}>{t.status}</Badge>
            </button>
          ))}
        </div>
      )}

      <Modal open={formOpen} onClose={() => setFormOpen(false)} title="New support request">
        <form onSubmit={createTicket} className="flex flex-col gap-4">
          <Field label="Subject" htmlFor="support-subject">
            <Input
              id="support-subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="What do you need help with?"
              maxLength={200}
              required
            />
          </Field>
          <Field label="Message" htmlFor="support-message">
            <Textarea
              id="support-message"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Describe the issue in as much detail as you can."
              maxLength={5000}
              required
            />
          </Field>
          <p className="text-xs text-muted">
            Our team replies in this thread. Responses may take some time.
            Never include your password.
          </p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={creating}>
              Send request
            </Button>
          </div>
        </form>
      </Modal>
    </main>
  );
}
