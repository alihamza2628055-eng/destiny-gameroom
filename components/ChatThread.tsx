"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ImagePlus, Mic, Send, Square } from "lucide-react";
import { getBrowserSupabase } from "@/lib/supabase";
import type {
  ConversationMember,
  MessageWithSender,
  Profile,
} from "@/lib/types";
import { Avatar, Button, Input, Spinner } from "./ui";
import MessageBubble, { type Receipt } from "./MessageBubble";

const MAX_TEXT = 5000;
const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

function isOnline(lastSeenAt: string | null): boolean {
  if (!lastSeenAt) return false;
  return Date.now() - new Date(lastSeenAt).getTime() < 5 * 60 * 1000;
}

/**
 * Reusable thread component: message list with Supabase Realtime,
 * read receipts, and a composer (text / photo / voice).
 *
 * Props: conversationId, otherProfile (null for support threads where the
 * other side is the support team, not one known profile), currentUserId.
 * When `blocked` is true the other side's messages are hidden and the
 * composer is disabled (the blocker cannot send).
 */
export default function ChatThread({
  conversationId,
  otherProfile,
  currentUserId,
  blocked = false,
}: {
  conversationId: string;
  otherProfile: Profile | null;
  currentUserId: string;
  blocked?: boolean;
}) {
  const [messages, setMessages] = useState<MessageWithSender[]>([]);
  const [members, setMembers] = useState<ConversationMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [micError, setMicError] = useState("");

  const listRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordStartRef = useRef<number>(0);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const scrollToBottom = useCallback(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, []);

  const loadMembers = useCallback(async () => {
    const sb = getBrowserSupabase();
    if (!sb) return;
    const { data } = await sb
      .from("conversation_members")
      .select("*")
      .eq("conversation_id", conversationId);
    if (data) setMembers(data);
  }, [conversationId]);

  const loadMessages = useCallback(async () => {
    const sb = getBrowserSupabase();
    if (!sb) {
      setError("Supabase is not configured.");
      setLoading(false);
      return;
    }
    const { data, error: err } = await sb
      .from("messages")
      .select("*, sender:profiles(*)")
      .eq("conversation_id", conversationId)
      .is("deleted_at", null)
      .order("created_at", { ascending: true });
    if (err) {
      setError(err.message);
    } else {
      setMessages((data ?? []) as MessageWithSender[]);
    }
    setLoading(false);
  }, [conversationId]);

  const markRead = useCallback(async () => {
    const sb = getBrowserSupabase();
    if (!sb) return;
    // RPCs are not in the generated Database type (Functions: never), so
    // call through a cast. The function exists in supabase/schema.sql.
    const rpc = sb.rpc as unknown as (
      fn: string,
      args: { p_conversation: string },
    ) => Promise<{ error: unknown }>;
    await rpc("mark_messages_read", { p_conversation: conversationId });
  }, [conversationId]);

  useEffect(() => {
    setLoading(true);
    void loadMessages();
    void loadMembers();
    void markRead();
  }, [conversationId, loadMessages, loadMembers, markRead]);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  // Realtime: append new inserts live, then mark them read.
  useEffect(() => {
    const sb = getBrowserSupabase();
    if (!sb) return;
    const channel = sb
      .channel(`messages:${conversationId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${conversationId}`,
        },
        async (payload) => {
          const row = payload.new as MessageWithSender;
          let sender: Profile | null = null;
          if (row.sender_id === currentUserId) {
            sender = null; // own message; sender profile not needed for rendering
          } else if (otherProfile && row.sender_id === otherProfile.id) {
            sender = otherProfile;
          } else {
            const { data } = await sb
              .from("profiles")
              .select("*")
              .eq("id", row.sender_id)
              .maybeSingle();
            sender = (data as Profile | null) ?? null;
          }
          setMessages((prev) => {
            if (prev.some((m) => m.id === row.id)) return prev;
            return [...prev, { ...row, sender }];
          });
          void markRead();
          void loadMembers();
        },
      )
      .subscribe();
    return () => {
      void sb.removeChannel(channel);
    };
  }, [conversationId, currentUserId, otherProfile, markRead, loadMembers]);

  const receiptFor = (m: MessageWithSender): Receipt => {
    if (m.sender_id !== currentUserId) return null;
    const others = members.filter((mb) => mb.user_id !== currentUserId);
    if (others.length === 0) return "sent";
    const seen = others.every(
      (mb) =>
        mb.last_read_at &&
        new Date(mb.last_read_at).getTime() >= new Date(m.created_at).getTime(),
    );
    return seen ? "seen" : "sent";
  };

  async function uploadToBucket(
    file: Blob,
    ext: string,
  ): Promise<string | null> {
    const sb = getBrowserSupabase();
    if (!sb) return null;
    const path = `${conversationId}/${crypto.randomUUID()}.${ext}`;
    const { error: upErr } = await sb.storage
      .from("message-attachments")
      .upload(path, file);
    if (upErr) {
      setError(upErr.message);
      return null;
    }
    const { data } = sb.storage
      .from("message-attachments")
      .getPublicUrl(path);
    return data.publicUrl;
  }

  async function insertMessage(row: {
    body: string;
    message_type: "text" | "image" | "voice" | "system";
    attachment_url?: string | null;
    attachment_type?: string | null;
    voice_duration_seconds?: number | null;
  }): Promise<string | null> {
    const sb = getBrowserSupabase();
    if (!sb) return null;
    const { data, error: err } = await sb
      .from("messages")
      .insert({
        conversation_id: conversationId,
        sender_id: currentUserId,
        ...row,
      })
      .select("id")
      .single();
    if (err) {
      setError(err.message);
      return null;
    }
    return data.id;
  }

  async function sendText(e?: React.FormEvent) {
    e?.preventDefault();
    const body = draft.trim();
    if (!body || sending || blocked) return;
    setSending(true);
    setError("");
    const id = await insertMessage({ body: body.slice(0, MAX_TEXT), message_type: "text" });
    if (id) {
      setDraft("");
      // Optimistic append; the Realtime insert will dedupe by id.
      setMessages((prev) =>
        prev.some((m) => m.id === id)
          ? prev
          : [
              ...prev,
              {
                id,
                conversation_id: conversationId,
                sender_id: currentUserId,
                body: body.slice(0, MAX_TEXT),
                message_type: "text",
                attachment_url: null,
                attachment_type: null,
                voice_duration_seconds: null,
                created_at: new Date().toISOString(),
                edited_at: null,
                deleted_at: null,
                sender: null,
              } satisfies MessageWithSender,
            ],
      );
    }
    setSending(false);
  }

  async function sendPhoto(file: File) {
    if (blocked || uploading) return;
    if (!file.type.startsWith("image/")) {
      setError("Please choose an image file.");
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError("Photo must be under 10 MB.");
      return;
    }
    setUploading(true);
    setError("");
    const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
    const url = await uploadToBucket(file, ext);
    if (url) {
      const messageId = await insertMessage({
        body: "[Photo]",
        message_type: "image",
        attachment_url: url,
        attachment_type: file.type,
      });
      if (messageId) {
        await getBrowserSupabase()
          ?.from("message_attachments")
          .insert({
            message_id: messageId,
            file_url: url,
            file_type: file.type,
            file_size: file.size,
          });
      }
    }
    setUploading(false);
  }

  async function startRecording() {
    setMicError("");
    if (blocked) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream, { mimeType: "audio/webm" });
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const seconds = Math.max(
          1,
          Math.round((Date.now() - recordStartRef.current) / 1000),
        );
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        if (blob.size === 0) return;
        setUploading(true);
        const url = await uploadToBucket(blob, "webm");
        if (url) {
          await insertMessage({
            body: "[Voice message]",
            message_type: "voice",
            attachment_url: url,
            attachment_type: "audio/webm",
            voice_duration_seconds: seconds,
          });
        }
        setUploading(false);
      };
      recorderRef.current = recorder;
      recordStartRef.current = Date.now();
      setRecordSeconds(0);
      recordTimerRef.current = setInterval(
        () => setRecordSeconds((s) => s + 1),
        1000,
      );
      recorder.start();
      setRecording(true);
    } catch {
      setMicError(
        "Microphone access was denied or is unavailable. Check your browser permissions and try again.",
      );
    }
  }

  function stopRecording() {
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    setRecording(false);
    recorderRef.current?.stop();
    recorderRef.current = null;
  }

  useEffect(() => {
    return () => {
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      recorderRef.current?.stop();
    };
  }, []);

  // Messages from a blocked user are hidden from the blocker.
  const visibleMessages = blocked
    ? messages.filter(
        (m) => !(otherProfile && m.sender_id === otherProfile.id),
      )
    : messages;

  const online = otherProfile ? isOnline(otherProfile.last_seen_at) : false;

  return (
    <div className="flex h-full flex-col">
      {otherProfile && (
        <div className="flex items-center gap-3 border-b border-white/10 pb-3">
          <div className="relative">
            <Avatar
              src={otherProfile.avatar_url}
              emoji={otherProfile.avatar_emoji}
              name={otherProfile.username}
              size="md"
            />
            <span
              className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-panel ${
                online ? "bg-emerald-500" : "bg-white/30"
              }`}
            />
          </div>
          <div>
            <p className="font-semibold text-cream">{otherProfile.username}</p>
            <p className="text-xs text-muted">{online ? "Online now" : "Offline"}</p>
          </div>
        </div>
      )}

      <div
        ref={listRef}
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto py-4"
      >
        {loading ? (
          <div className="flex justify-center py-10">
            <Spinner />
          </div>
        ) : visibleMessages.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted">
            No messages yet. Say hello!
          </p>
        ) : (
          visibleMessages.map((m) => (
            <MessageBubble
              key={m.id}
              message={m}
              isOwn={m.sender_id === currentUserId}
              receipt={receiptFor(m)}
              senderName={
                m.sender_id === currentUserId
                  ? undefined
                  : (m.sender?.username ?? otherProfile?.username ?? "Support")
              }
            />
          ))
        )}
      </div>

      {error && <p className="pb-2 text-sm text-red-400">{error}</p>}
      {micError && <p className="pb-2 text-sm text-red-400">{micError}</p>}
      {blocked && (
        <p className="pb-2 text-sm text-muted">
          You blocked this player. Their messages are hidden and you cannot send messages here.
        </p>
      )}

      <form onSubmit={sendText} className="flex items-center gap-2 border-t border-white/10 pt-3">
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void sendPhoto(f);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          aria-label="Send a photo"
          title="Send a photo"
          disabled={blocked || uploading}
          onClick={() => fileRef.current?.click()}
          className="rounded-lg p-2 text-gold transition hover:bg-white/5 disabled:opacity-50"
        >
          <ImagePlus size={20} />
        </button>
        {recording ? (
          <div className="flex flex-1 items-center gap-2">
            <span className="flex items-center gap-2 text-sm text-red-400">
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-500" />
              Recording {Math.floor(recordSeconds / 60)}:
              {String(recordSeconds % 60).padStart(2, "0")}
            </span>
            <Button type="button" size="sm" variant="danger" onClick={stopRecording}>
              <Square size={14} /> Stop &amp; send
            </Button>
          </div>
        ) : (
          <>
            <Input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={blocked ? "You blocked this player" : "Write a message…"}
              maxLength={MAX_TEXT}
              disabled={blocked || sending}
              className="flex-1"
            />
            <button
              type="button"
              aria-label="Record a voice message"
              title="Record a voice message"
              disabled={blocked || uploading}
              onClick={() => void startRecording()}
              className="rounded-lg p-2 text-gold transition hover:bg-white/5 disabled:opacity-50"
            >
              <Mic size={20} />
            </button>
            <Button type="submit" size="sm" loading={sending || uploading} disabled={blocked || !draft.trim()}>
              <Send size={15} />
            </Button>
          </>
        )}
      </form>
      <p className="pt-1 text-right text-[11px] text-muted">
        {draft.length}/{MAX_TEXT}
      </p>
    </div>
  );
}
