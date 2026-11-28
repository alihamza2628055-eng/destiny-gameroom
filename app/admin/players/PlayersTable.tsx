"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, ShieldAlert } from "lucide-react";
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  Modal,
  Select,
  Spinner,
} from "@/components/ui";
import { fmtDate, isOnline } from "../_format";
import type { Profile } from "@/lib/types";

type PlayerDetail = {
  profile: Profile;
  devices: {
    id: string;
    device_id: string;
    device_name: string | null;
    platform: string | null;
    last_seen_at: string | null;
    created_at: string;
  }[];
  messageCount: number;
  friendCount: number;
  recentMessages: {
    id: string;
    body: string;
    created_at: string;
    conversation_id: string;
  }[];
};

async function callPlayers(body: Record<string, unknown>) {
  const res = await fetch("/api/admin/players", {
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

export default function PlayersTable({
  players,
  isSuper,
  query,
}: {
  players: Profile[];
  isSuper: boolean;
  query: string;
}) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<PlayerDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [showActivityFor, setShowActivityFor] = useState<PlayerDetail | null>(
    null,
  );

  async function act(
    action: "suspend" | "restore" | "set_role",
    userId: string,
    role?: string,
  ) {
    setError(null);
    setBusyId(userId);
    try {
      await callPlayers({ action, user_id: userId, role });
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action failed");
    } finally {
      setBusyId(null);
    }
  }

  async function openDetail(userId: string, activity = false) {
    setError(null);
    setDetailLoading(true);
    try {
      const res = await fetch(
        `/api/admin/players?user_id=${encodeURIComponent(userId)}`,
      );
      const data: unknown = await res.json();
      if (!res.ok) {
        const msg =
          data && typeof data === "object" && "error" in data
            ? String((data as { error: unknown }).error)
            : `Request failed (${res.status})`;
        throw new Error(msg);
      }
      const d = data as PlayerDetail;
      if (activity) setShowActivityFor(d);
      else setDetail(d);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load player");
    } finally {
      setDetailLoading(false);
    }
  }

  if (players.length === 0) {
    return (
      <Card>
        <EmptyState
          title={query ? "No players match your search" : "No players yet"}
          text={
            query
              ? `Nothing found for “${query}”. Try a different username or display name.`
              : "Players will appear here once they register."
          }
        />
      </Card>
    );
  }

  return (
    <>
      {error && (
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}
      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead>
            <tr className="border-b border-white/10 text-xs uppercase tracking-wider text-muted">
              <th className="px-4 py-3">Player</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Joined</th>
              <th className="px-4 py-3">Last seen</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {players.map((p) => {
              const busy = busyId === p.id;
              return (
                <tr key={p.id} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <Avatar
                        src={p.avatar_url}
                        emoji={p.avatar_emoji}
                        name={p.username ?? p.full_name}
                      />
                      <div className="min-w-0">
                        <p className="flex items-center gap-2 font-medium text-cream">
                          <span className="truncate">{p.username ?? "—"}</span>
                          {isOnline(p.last_seen_at) && (
                            <span
                              className="inline-block h-2 w-2 shrink-0 rounded-full bg-emerald-400"
                              title="Online now"
                            />
                          )}
                        </p>
                        <p className="truncate text-xs text-muted">
                          {p.full_name ?? "No display name"}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <Badge
                      variant={
                        p.role === "super_admin"
                          ? "gold"
                          : p.role === "admin"
                            ? "green"
                            : "muted"
                      }
                    >
                      {p.role}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">
                    <Badge
                      variant={p.status === "suspended" ? "red" : "green"}
                    >
                      {p.status}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-muted">{fmtDate(p.created_at)}</td>
                  <td className="px-4 py-3 text-muted">
                    {p.last_seen_at ? fmtDate(p.last_seen_at) : "Never"}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy || detailLoading}
                        onClick={() => openDetail(p.id)}
                      >
                        <Eye size={14} /> Profile
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy || detailLoading}
                        onClick={() => openDetail(p.id, true)}
                      >
                        Activity
                      </Button>
                      {p.status === "suspended" ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          loading={busy}
                          onClick={() => act("restore", p.id)}
                        >
                          Restore
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="danger"
                          disabled={busy}
                          loading={busy}
                          onClick={() => {
                            if (
                              window.confirm(
                                `Suspend ${p.username ?? "this player"}? They will not be able to use the app until restored.`,
                              )
                            ) {
                              void act("suspend", p.id);
                            }
                          }}
                        >
                          Suspend
                        </Button>
                      )}
                      {isSuper && (
                        <Select
                          aria-label={`Role for ${p.username ?? "player"}`}
                          value={p.role}
                          disabled={busy}
                          onChange={(e) => {
                            const role = e.target.value;
                            if (
                              role !== p.role &&
                              window.confirm(
                                `Change ${p.username ?? "this player"}'s role to ${role}?`,
                              )
                            ) {
                              void act("set_role", p.id, role);
                            } else {
                              e.target.value = p.role;
                            }
                          }}
                        >
                          <option value="customer">customer</option>
                          <option value="admin">admin</option>
                          <option value="super_admin">super_admin</option>
                        </Select>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
      <p className="text-xs text-muted">
        {players.length} player{players.length === 1 ? "" : "s"} shown
        (most recent first, capped at 100). Role changes are super-admin only
        and are recorded in the moderation log.
      </p>

      {/* View profile modal */}
      <Modal
        open={detail !== null}
        onClose={() => setDetail(null)}
        title={detail ? `Profile: ${detail.profile.username ?? "—"}` : undefined}
      >
        {detailLoading && <Spinner />}
        {detail && (
          <div className="flex flex-col gap-4 text-sm">
            <div className="flex items-center gap-3">
              <Avatar
                src={detail.profile.avatar_url}
                emoji={detail.profile.avatar_emoji}
                name={detail.profile.username ?? detail.profile.full_name}
                size="lg"
              />
              <div>
                <p className="font-semibold text-cream">
                  {detail.profile.full_name ?? "No display name"}
                </p>
                <p className="text-muted">@{detail.profile.username ?? "—"}</p>
                <p className="text-xs text-muted">
                  {detail.profile.bio ?? "No bio"}
                </p>
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <div>
                <dt className="text-xs uppercase tracking-wider text-muted">Role</dt>
                <dd className="text-cream">{detail.profile.role}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wider text-muted">Status</dt>
                <dd className="text-cream">{detail.profile.status}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wider text-muted">Joined</dt>
                <dd className="text-cream">{fmtDate(detail.profile.created_at)}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wider text-muted">Last seen</dt>
                <dd className="text-cream">
                  {detail.profile.last_seen_at
                    ? fmtDate(detail.profile.last_seen_at)
                    : "Never"}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wider text-muted">Friends</dt>
                <dd className="text-cream">{detail.friendCount}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wider text-muted">Messages sent</dt>
                <dd className="text-cream">{detail.messageCount}</dd>
              </div>
            </dl>
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-gold">
                Devices ({detail.devices.length})
              </p>
              {detail.devices.length === 0 ? (
                <p className="text-muted">No devices recorded.</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {detail.devices.map((d) => (
                    <li
                      key={d.id}
                      className="rounded-lg border border-white/10 px-3 py-2"
                    >
                      <p className="text-cream">
                        {d.device_name ?? d.device_id}
                      </p>
                      <p className="text-xs text-muted">
                        {d.platform ?? "Unknown platform"} · last seen{" "}
                        {d.last_seen_at ? fmtDate(d.last_seen_at) : "never"}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* View activity modal */}
      <Modal
        open={showActivityFor !== null}
        onClose={() => setShowActivityFor(null)}
        title={
          showActivityFor
            ? `Activity: ${showActivityFor.profile.username ?? "—"}`
            : undefined
        }
      >
        {showActivityFor && (
          <div className="flex flex-col gap-4 text-sm">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-gold">
                Recent messages ({showActivityFor.messageCount} total sent)
              </p>
              {showActivityFor.recentMessages.length === 0 ? (
                <p className="text-muted">No messages yet.</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {showActivityFor.recentMessages.map((m) => (
                    <li
                      key={m.id}
                      className="rounded-lg border border-white/10 px-3 py-2"
                    >
                      <p className="text-cream">{m.body}</p>
                      <p className="text-xs text-muted">{fmtDate(m.created_at)}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-gold">
                Logins (device last seen)
              </p>
              {showActivityFor.devices.length === 0 ? (
                <p className="text-muted">No devices recorded.</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {showActivityFor.devices.map((d) => (
                    <li
                      key={d.id}
                      className="rounded-lg border border-white/10 px-3 py-2"
                    >
                      <p className="text-cream">
                        {d.device_name ?? d.device_id}
                      </p>
                      <p className="text-xs text-muted">
                        {d.platform ?? "Unknown platform"} · last seen{" "}
                        {d.last_seen_at ? fmtDate(d.last_seen_at) : "never"}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <p className="flex items-start gap-2 text-xs text-muted">
              <ShieldAlert size={14} className="mt-0.5 shrink-0" />
              Message content shown here is visible to admins under the
              messaging moderation policy.
            </p>
          </div>
        )}
      </Modal>
    </>
  );
}
