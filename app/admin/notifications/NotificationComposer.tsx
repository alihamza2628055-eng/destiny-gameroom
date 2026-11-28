"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, Search, X } from "lucide-react";
import {
  Button,
  Card,
  Field,
  Input,
  Select,
  Textarea,
} from "@/components/ui";

type PickedUser = { id: string; username: string | null; full_name: string | null };

type PushResult = { sent?: number; failed?: number; total?: number };

export default function NotificationComposer() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [audience, setAudience] = useState("all");
  const [search, setSearch] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<PickedUser[]>([]);
  const [picked, setPicked] = useState<PickedUser[]>([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<PushResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notConfigured, setNotConfigured] = useState(false);

  async function searchUsers() {
    const q = search.trim();
    if (!q) return;
    setSearching(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/players?search=${encodeURIComponent(q)}`);
      const data: unknown = await res.json();
      if (!res.ok) {
        throw new Error(
          data && typeof data === "object" && "error" in data
            ? String((data as { error: unknown }).error)
            : `Search failed (${res.status})`,
        );
      }
      const users = (data as { users?: PickedUser[] }).users ?? [];
      setResults(users.filter((u) => !picked.some((p) => p.id === u.id)));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Search failed");
    } finally {
      setSearching(false);
    }
  }

  async function send() {
    setError(null);
    setResult(null);
    setNotConfigured(false);
    if (!title.trim() || !body.trim()) {
      setError("Title and message are required.");
      return;
    }
    if (audience === "custom" && picked.length === 0) {
      setError("Pick at least one player for a custom audience.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/push/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          body: body.trim(),
          image_url: imageUrl.trim() || undefined,
          target_audience: audience,
          target_user_ids:
            audience === "custom" ? picked.map((p) => p.id) : undefined,
        }),
      });
      const data: unknown = await res.json().catch(() => ({}));
      if (res.status === 404) {
        setNotConfigured(true);
        setError(
          "Push is not configured: POST /api/push/send does not exist yet. Ask the push owner to finish that endpoint, then try again. Nothing was sent.",
        );
        return;
      }
      if (!res.ok) {
        const msg =
          data && typeof data === "object" && "error" in data
            ? String((data as { error: unknown }).error)
            : `Push send failed (${res.status})`;
        if (/not configured|vapid|push/i.test(msg)) setNotConfigured(true);
        throw new Error(msg);
      }
      setResult(data as PushResult);
      setTitle("");
      setBody("");
      setImageUrl("");
      setPicked([]);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send the notification");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <h3 className="font-display text-lg font-bold text-cream">
        Compose a broadcast
      </h3>

      {notConfigured && (
        <div className="mt-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          <strong>Push not configured.</strong> The push service is not set
          up (missing endpoint or VAPID keys). Broadcasts cannot be delivered
          until the push owner configures it. This page will keep working once
          it is.
        </div>
      )}
      {error && !notConfigured && (
        <div className="mt-3 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}
      {notConfigured && error && (
        <p className="mt-3 text-sm text-muted">{error}</p>
      )}
      {result && (
        <div className="mt-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
          Broadcast sent: {result.sent ?? 0} delivered
          {typeof result.failed === "number" ? `, ${result.failed} failed` : ""}
          {typeof result.total === "number" ? `, ${result.total} targeted` : ""}.
        </div>
      )}

      <div className="mt-4 flex flex-col gap-3">
        <Field label="Title">
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Notification title"
            maxLength={120}
          />
        </Field>
        <Field label="Message">
          <Textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="What should players see?"
            rows={3}
            maxLength={500}
          />
        </Field>
        <Field label="Image URL (optional)">
          <Input
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            placeholder="https://…"
          />
        </Field>
        <Field label="Target audience">
          <Select value={audience} onChange={(e) => setAudience(e.target.value)}>
            <option value="all">All players</option>
            <option value="online">Online players</option>
            <option value="admins">Admins only</option>
            <option value="custom">Custom (pick players below)</option>
          </Select>
        </Field>

        {audience === "custom" && (
          <div className="flex flex-col gap-2 rounded-lg border border-white/10 p-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-gold">
              Pick players
            </p>
            <div className="flex gap-2">
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void searchUsers();
                  }
                }}
                placeholder="Search by username…"
              />
              <Button
                variant="outline"
                disabled={searching}
                loading={searching}
                onClick={() => void searchUsers()}
              >
                <Search size={15} /> Search
              </Button>
            </div>
            {results.length > 0 && (
              <ul className="flex flex-col divide-y divide-white/5">
                {results.map((u) => (
                  <li key={u.id} className="flex items-center justify-between py-1.5 text-sm">
                    <span className="text-cream">
                      @{u.username ?? "—"}
                      {u.full_name ? ` · ${u.full_name}` : ""}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setPicked((p) => [...p, u]);
                        setResults((r) => r.filter((x) => x.id !== u.id));
                      }}
                    >
                      Add
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            {picked.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {picked.map((u) => (
                  <span
                    key={u.id}
                    className="inline-flex items-center gap-1 rounded-full border border-gold/40 bg-gold/15 px-2.5 py-0.5 text-xs text-gold-light"
                  >
                    @{u.username ?? "—"}
                    <button
                      aria-label={`Remove ${u.username ?? "player"}`}
                      onClick={() =>
                        setPicked((p) => p.filter((x) => x.id !== u.id))
                      }
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}
            {picked.length === 0 && (
              <p className="text-xs text-muted">
                No players picked yet. Search by username and add them.
              </p>
            )}
          </div>
        )}

        <div>
          <Button disabled={busy} loading={busy} onClick={() => void send()}>
            <Bell size={16} /> Send broadcast
          </Button>
        </div>
      </div>
    </Card>
  );
}
