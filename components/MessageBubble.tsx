"use client";

import type { MessageWithSender } from "@/lib/types";

export type Receipt = "seen" | "sent" | null;

function formatTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** Single message rendering: text / image / voice, timestamp, read receipt. */
export default function MessageBubble({
  message,
  isOwn,
  receipt = null,
  senderName,
}: {
  message: MessageWithSender;
  isOwn: boolean;
  receipt?: Receipt;
  senderName?: string;
}) {
  if (message.deleted_at) {
    return (
      <div className={`flex ${isOwn ? "justify-end" : "justify-start"}`}>
        <div className="max-w-[80%] rounded-xl bg-white/5 px-4 py-2 text-sm italic text-muted">
          Message deleted
        </div>
      </div>
    );
  }

  return (
    <div className={`flex ${isOwn ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[80%] rounded-xl px-4 py-2 ${
          isOwn
            ? "bg-gold/90 text-charcoal"
            : "border border-white/10 bg-navy-light text-cream"
        }`}
      >
        {!isOwn && senderName && (
          <p className="mb-1 text-xs font-semibold text-gold">{senderName}</p>
        )}
        {message.message_type === "image" && message.attachment_url ? (
          <div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={message.attachment_url}
              alt="Shared photo"
              className="max-h-64 max-w-full rounded-lg object-contain"
            />
            {message.body && message.body !== "[Photo]" && (
              <p className="mt-1 text-sm break-words whitespace-pre-wrap">{message.body}</p>
            )}
          </div>
        ) : message.message_type === "voice" && message.attachment_url ? (
          <div>
            <audio controls src={message.attachment_url} className="max-w-full" />
            {message.voice_duration_seconds != null && (
              <p className="mt-1 text-xs opacity-70">
                Voice message · {message.voice_duration_seconds}s
              </p>
            )}
          </div>
        ) : (
          <p className="text-sm break-words whitespace-pre-wrap">{message.body}</p>
        )}
        <div
          className={`mt-1 flex items-center justify-end gap-2 text-[11px] ${
            isOwn ? "text-charcoal/70" : "text-muted"
          }`}
        >
          <span>{formatTime(message.created_at)}</span>
          {isOwn && receipt && <span>{receipt === "seen" ? "Seen" : "Sent"}</span>}
        </div>
      </div>
    </div>
  );
}
