"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Ban, Flag, ShieldAlert } from "lucide-react";
import { getBrowserSupabase } from "@/lib/supabase";
import type { Conversation, ConversationMember, Profile } from "@/lib/types";
import {
  Button,
  Card,
  EmptyState,
  Field,
  Modal,
  Select,
  Spinner,
  Textarea,
} from "@/components/ui";
import ChatThread from "@/components/ChatThread";

const REPORT_REASONS = [
  "Harassment or bullying",
  "Spam or scam",
  "Inappropriate content",
  "Threats or violence",
  "Impersonation",
  "Other",
];

/** Direct thread view: header with Block / Report, ChatThread below. */
export default function MessageThreadPage() {
  const params = useParams();
  const router = useRouter();
  const conversationId = params.id as string;

  const [userId, setUserId] = useState<string | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [configured, setConfigured] = useState(true);
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [other, setOther] = useState<Profile | null>(null);
  const [myMembership, setMyMembership] = useState<ConversationMember | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [blockOpen, setBlockOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState("");
  const [busy, setBusy] = useState(false);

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

  const loadThread = useCallback(async (uid: string) => {
    const sb = getBrowserSupabase();
    if (!sb) return;
    setLoading(true);
    const { data: conv } = await sb
      .from("conversations")
      .select("*")
      .eq("id", conversationId)
      .maybeSingle();
    if (!conv) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    setConversation(conv as Conversation);
    const { data: members } = await sb
      .from("conversation_members")
      .select("*, profile:profiles(*)")
      .eq("conversation_id", conversationId);
    const rows = (members ?? []) as (ConversationMember & {
      profile: Profile | null;
    })[];
    const mine = rows.find((m) => m.user_id === uid);
    if (!mine) {
      // Caller is not a member: do not reveal the conversation.
      setNotFound(true);
      setLoading(false);
      return;
    }
    setMyMembership(mine);
    const otherRow = rows.find((m) => m.user_id !== uid);
    setOther(otherRow?.profile ?? null);
    setLoading(false);
  }, [conversationId]);

  useEffect(() => {
    if (userId) void loadThread(userId);
  }, [userId, loadThread]);

  async function blockUser() {
    const sb = getBrowserSupabase();
    if (!sb || !userId) return;
    setBusy(true);
    const { error: err } = await sb
      .from("conversation_members")
      .update({ is_blocked: true })
      .eq("conversation_id", conversationId)
      .eq("user_id", userId);
    if (err) setError(err.message);
    else {
      setMyMembership((m) => (m ? { ...m, is_blocked: true } : m));
      setNotice("Player blocked. Their messages are hidden and you cannot send messages here.");
    }
    setBlockOpen(false);
    setBusy(false);
  }

  async function unblockUser() {
    const sb = getBrowserSupabase();
    if (!sb || !userId) return;
    setBusy(true);
    const { error: err } = await sb
      .from("conversation_members")
      .update({ is_blocked: false })
      .eq("conversation_id", conversationId)
      .eq("user_id", userId);
    if (err) setError(err.message);
    else {
      setMyMembership((m) => (m ? { ...m, is_blocked: false } : m));
      setNotice("Player unblocked.");
    }
    setBusy(false);
  }

  async function submitReport() {
    const sb = getBrowserSupabase();
    if (!sb || !userId || !other) return;
    setBusy(true);
    const { error: err } = await sb.from("reports").insert({
      reporter_id: userId,
      reported_user_id: other.id,
      reason: reportReason,
      details: reportDetails.trim() || null,
      status: "open",
    });
    if (err) setError(err.message);
    else {
      setNotice("Report sent. Our team will review it.");
      setReportOpen(false);
      setReportDetails("");
    }
    setBusy(false);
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
        <Card>Set Supabase environment variables to use messages.</Card>
      </main>
    );
  }

  if (!userId) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <Card>
          <EmptyState
            title="Sign in to read messages"
            text="You need an account to view private conversations."
            action={<Button onClick={() => router.push("/")}>Go to sign in</Button>}
          />
        </Card>
      </main>
    );
  }

  if (notFound || !conversation) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <Card>
          <EmptyState
            icon={<ShieldAlert size={32} />}
            title="Not found"
            text="This conversation does not exist or you are not a member of it."
            action={<Button onClick={() => router.push("/messages")}>Back to messages</Button>}
          />
        </Card>
      </main>
    );
  }

  const blocked = myMembership?.is_blocked ?? false;

  return (
    <main className="mx-auto flex h-screen max-w-3xl flex-col px-4 py-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <Button variant="ghost" size="sm" onClick={() => router.push("/messages")}>
          <ArrowLeft size={16} /> Messages
        </Button>
        {other && (
          <div className="flex gap-2">
            {blocked ? (
              <Button size="sm" variant="outline" loading={busy} onClick={() => void unblockUser()}>
                <Ban size={14} /> Unblock
              </Button>
            ) : (
              <Button size="sm" variant="outline" onClick={() => setBlockOpen(true)}>
                <Ban size={14} /> Block
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={() => setReportOpen(true)}>
              <Flag size={14} /> Report
            </Button>
          </div>
        )}
      </div>

      {error && (
        <p className="mb-3 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2 text-sm text-red-300">
          {error}
        </p>
      )}
      {notice && (
        <p className="mb-3 rounded-lg border border-gold/40 bg-gold/10 px-4 py-2 text-sm text-gold-light">
          {notice}
          <button onClick={() => setNotice("")} className="float-right">×</button>
        </p>
      )}

      <Card className="flex min-h-0 flex-1 flex-col">
        <ChatThread
          conversationId={conversationId}
          otherProfile={other}
          currentUserId={userId}
          blocked={blocked}
        />
      </Card>

      <Modal open={blockOpen} onClose={() => setBlockOpen(false)} title="Block this player?">
        <p className="text-sm text-cream/80">
          Blocking {other?.username} hides their messages from you and stops
          you sending messages in this conversation. You can unblock them later.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setBlockOpen(false)}>
            Cancel
          </Button>
          <Button variant="danger" loading={busy} onClick={() => void blockUser()}>
            Block player
          </Button>
        </div>
      </Modal>

      <Modal open={reportOpen} onClose={() => setReportOpen(false)} title={`Report ${other?.username ?? "player"}`}>
        <div className="flex flex-col gap-4">
          <Field label="Reason" htmlFor="report-reason">
            <Select
              id="report-reason"
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
            >
              {REPORT_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Details (optional)" htmlFor="report-details">
            <Textarea
              id="report-details"
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder="What happened? Include any useful detail."
              maxLength={2000}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setReportOpen(false)}>
              Cancel
            </Button>
            <Button loading={busy} onClick={() => void submitReport()}>
              Send report
            </Button>
          </div>
        </div>
      </Modal>
    </main>
  );
}
