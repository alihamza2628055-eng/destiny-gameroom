"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { Badge, Button, Card, Field, Input } from "@/components/ui";
import { fmtDate } from "../_format";
import type { AdminAccountRow } from "./page";

async function callSettings(body: Record<string, unknown>) {
  const res = await fetch("/api/admin/settings", {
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
}

export default function AdminAccounts({
  accounts,
  currentUserId,
}: {
  accounts: AdminAccountRow[];
  currentUserId: string;
}) {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function run(action: string, payload: Record<string, unknown>) {
    setError(null);
    setNotice(null);
    setBusyId((payload.user_id as string | undefined) ?? "grant");
    try {
      await callSettings({ action, ...payload });
      setNotice("Admin accounts updated.");
      setUsername("");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action failed");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Card>
      <h3 className="flex items-center gap-2 font-display text-lg font-bold text-cream">
        <ShieldCheck size={18} className="text-gold" />
        Admin accounts
      </h3>
      <p className="text-xs text-muted">
        Super-admin only. Granting admin sets the player&apos;s profile role
        to admin and adds them to admin_users. You cannot change your own
        role, and the last super-admin cannot be revoked or demoted.
      </p>

      {error && (
        <div className="mt-3 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="mt-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
          {notice}
        </div>
      )}

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <Field label="Grant admin by username">
            <Input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="player username"
            />
          </Field>
        </div>
        <Button
          disabled={busyId !== null || username.trim() === ""}
          loading={busyId === "grant"}
          onClick={() => void run("grant_admin", { username: username.trim() })}
        >
          Grant admin
        </Button>
      </div>

      {accounts.length === 0 ? (
        <p className="mt-4 text-sm text-muted">
          No admin accounts found in admin_users.
        </p>
      ) : (
        <ul className="mt-4 flex flex-col divide-y divide-white/5">
          {accounts.map((a) => {
            const isSelf = a.userId === currentUserId;
            const busy = busyId === a.userId;
            return (
              <li key={a.userId} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-cream">
                    @{a.username ?? "—"}
                    {a.fullName ? ` · ${a.fullName}` : ""}
                    {isSelf && (
                      <Badge variant="gold" className="ml-2">
                        you
                      </Badge>
                    )}
                  </p>
                  <p className="text-xs text-muted">
                    Granted {fmtDate(a.grantedAt)}
                  </p>
                </div>
                <Badge variant={a.role === "super_admin" ? "gold" : "green"}>
                  {a.role}
                </Badge>
                {!isSelf && (
                  <div className="flex gap-2">
                    {a.role === "admin" ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        loading={busy}
                        onClick={() =>
                          void run("set_super_admin", { user_id: a.userId })
                        }
                      >
                        Make super-admin
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        loading={busy}
                        onClick={() =>
                          void run("set_admin", { user_id: a.userId })
                        }
                      >
                        Demote to admin
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={busy}
                      onClick={() => {
                        if (
                          window.confirm(
                            `Revoke admin access for @${a.username ?? a.userId}? Their role returns to customer.`,
                          )
                        ) {
                          void run("revoke_admin", { user_id: a.userId });
                        }
                      }}
                    >
                      Revoke
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
