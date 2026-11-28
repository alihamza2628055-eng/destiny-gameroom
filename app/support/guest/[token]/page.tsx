"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { LifeBuoy } from "lucide-react";
import { Button, Card, Field, Spinner, Textarea } from "@/components/ui";

type GuestMessage = {
  id: string;
  sender_id: string;
  body: string;
  message_type: string;
  created_at: string;
};

type GuestTicket = {
  id: string;
  guest_name: string | null;
  subject: string;
  status: string;
  created_at: string;
};

/**
 * Guest follow-up page (/support/guest/[token]).
 *
 * Messages stored with the "[Guest ...]" prefix are the guest's own words;
 * unprefixed messages are admin replies. The prefix is stripped for display.
 * See app/api/support/guest/_shared.ts for why guest messages carry an
 * admin sender id.
 */
function parseGuestMessage(body: string): { fromGuest: boolean; text: string } {
  const firstMatch = body.match(/^\[Guest:[^\]]+\]\s*/);
  if (firstMatch) {
    return { fromGuest: true, text: body.slice(firstMatch[0].length) };
  }
  if (body.startsWith("[Guest] ")) {
    return { fromGuest: true, text: body.slice("[Guest] ".length) };
  }
  return { fromGuest: false, text: body };
}

export default function GuestFollowUpPage() {
  const params = useParams();
  const token = params.token as string;

  const [ticket, setTicket] = useState<GuestTicket | null>(null);
  const [messages, setMessages] = useState<GuestMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState("");

  const lookup = useCallback(async () => {
    setError("");
    try {
      const res = await fetch("/api/support/guest/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Could not load this request.");
        setLoading(false);
        return;
      }
      setTicket(data.ticket as GuestTicket);
      setMessages((data.messages ?? []) as GuestMessage[]);
    } catch {
      setError("Could not reach the server. Please try again later.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void lookup();
  }, [lookup]);

  async function sendReply(e: React.FormEvent) {
    e.preventDefault();
    const text = reply.trim();
    if (!text || sending) return;
    setSending(true);
    setError("");
    try {
      const res = await fetch("/api/support/guest/reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, body: text }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Could not send your reply.");
        return;
      }
      setReply("");
      setNotice("Reply sent.");
      await lookup();
    } catch {
      setError("Could not reach the server. Please try again later.");
    } finally {
      setSending(false);
    }
  }

  if (loading) {
    return (
      <main className="mx-auto flex min-h-screen max-w-3xl items-center justify-center px-4">
        <Spinner />
      </main>
    );
  }

  if (error && !ticket) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <Card>
          <h1 className="mb-2 font-display text-2xl font-bold text-cream">
            Request not found
          </h1>
          <p className="text-sm text-muted">{error}</p>
          <p className="mt-2 text-sm text-muted">
            Check your follow-up code and try again, or open a new guest
            support request.
          </p>
        </Card>
      </main>
    );
  }

  const closed = ticket?.status === "closed";

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <Card>
        <h1 className="mb-1 flex items-center gap-2 font-display text-2xl font-bold text-cream">
          <LifeBuoy size={24} className="text-gold" />
          {ticket?.subject ?? "Support request"}
        </h1>
        <p className="mb-1 text-sm text-muted">
          Status: <span className="font-semibold text-gold-light">{ticket?.status}</span>
          {ticket?.guest_name ? ` · for ${ticket.guest_name}` : ""}
        </p>
        <p className="mb-6 text-sm text-muted">
          Responses may take some time. Never share your password — support
          will never ask for it.
        </p>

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

        <div className="flex flex-col gap-3 border-y border-white/10 py-4">
          {messages.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted">No messages yet.</p>
          ) : (
            messages.map((m) => {
              const parsed = parseGuestMessage(m.body);
              return (
                <div
                  key={m.id}
                  className={`flex ${parsed.fromGuest ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[80%] rounded-xl px-4 py-2 ${
                      parsed.fromGuest
                        ? "bg-gold/90 text-charcoal"
                        : "border border-white/10 bg-navy-light text-cream"
                    }`}
                  >
                    {!parsed.fromGuest && (
                      <p className="mb-1 text-xs font-semibold text-gold">Support team</p>
                    )}
                    <p className="text-sm break-words whitespace-pre-wrap">{parsed.text}</p>
                    <p
                      className={`mt-1 text-right text-[11px] ${
                        parsed.fromGuest ? "text-charcoal/70" : "text-muted"
                      }`}
                    >
                      {new Date(m.created_at).toLocaleString()}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {closed ? (
          <p className="pt-4 text-sm text-muted">
            This request is closed. To get more help, please open a new guest
            support request.
          </p>
        ) : (
          <form onSubmit={sendReply} className="flex flex-col gap-3 pt-4">
            <Field label="Send a follow-up" htmlFor="guest-reply">
              <Textarea
                id="guest-reply"
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                placeholder="Write your follow-up message…"
                maxLength={5000}
                required
              />
            </Field>
            <div className="flex items-center justify-between">
              <Button type="button" variant="ghost" size="sm" onClick={() => void lookup()}>
                Refresh replies
              </Button>
              <Button type="submit" loading={sending}>
                Send reply
              </Button>
            </div>
          </form>
        )}
      </Card>
    </main>
  );
}
