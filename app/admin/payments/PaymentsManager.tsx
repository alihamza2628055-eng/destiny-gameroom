"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Badge, Card, EmptyState, Select } from "@/components/ui";
import { fmtDate } from "../_format";
import type { PaymentMethod } from "@/lib/types";

const STATUSES = ["Available", "Not available", "Temporarily disabled"] as const;

export default function PaymentsManager({
  methods,
}: {
  methods: PaymentMethod[];
}) {
  const router = useRouter();
  const [busyName, setBusyName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function changeStatus(name: string, status: string) {
    setError(null);
    setBusyName(name);
    try {
      const res = await fetch("/api/admin/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, status }),
      });
      const data: unknown = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg =
          data && typeof data === "object" && "error" in data
            ? String((data as { error: unknown }).error)
            : `Request failed (${res.status})`;
        throw new Error(msg);
      }
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update the status");
    } finally {
      setBusyName(null);
    }
  }

  if (methods.length === 0) {
    return (
      <Card>
        <EmptyState
          title="No payment methods listed"
          text="Payment methods are seeded in the database. Nothing to configure here yet."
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
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead>
            <tr className="border-b border-white/10 text-xs uppercase tracking-wider text-muted">
              <th className="px-4 py-3">Method</th>
              <th className="px-4 py-3">Displayed status</th>
              <th className="px-4 py-3">Last updated</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {methods.map((m) => (
              <tr key={m.name} className="hover:bg-white/[0.02]">
                <td className="px-4 py-3 font-medium text-cream">{m.name}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <Badge
                      variant={
                        m.status === "Available"
                          ? "green"
                          : m.status === "Temporarily disabled"
                            ? "gold"
                            : "muted"
                      }
                    >
                      {m.status}
                    </Badge>
                    <Select
                      aria-label={`Status for ${m.name}`}
                      value={m.status}
                      disabled={busyName === m.name}
                      onChange={(e) => void changeStatus(m.name, e.target.value)}
                      className="w-56"
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </Select>
                  </div>
                </td>
                <td className="px-4 py-3 text-muted">{fmtDate(m.updated_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <p className="text-xs text-muted">
        Status changes are recorded in the moderation log. They only affect
        the information shown to players; no money moves.
      </p>
    </>
  );
}
