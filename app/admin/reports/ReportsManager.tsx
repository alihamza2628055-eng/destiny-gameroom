"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Badge, Button, Card, EmptyState, Modal } from "@/components/ui";
import { fmtDate } from "../_format";
import type { ReportRow } from "./page";

async function callReports(body: Record<string, unknown>) {
  const res = await fetch("/api/admin/reports", {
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

function statusBadge(status: string) {
  if (status === "open") return <Badge variant="red">open</Badge>;
  if (status === "actioned") return <Badge variant="green">actioned</Badge>;
  if (status === "dismissed") return <Badge variant="muted">dismissed</Badge>;
  return <Badge variant="gold">reviewed</Badge>;
}

export default function ReportsManager({ reports }: { reports: ReportRow[] }) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<ReportRow | null>(null);

  async function act(
    action: "review" | "dismiss" | "action",
    report: ReportRow,
  ) {
    setError(null);
    setBusyId(report.id);
    try {
      await callReports({ action, report_id: report.id });
      setConfirmAction(null);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action failed");
    } finally {
      setBusyId(null);
    }
  }

  if (reports.length === 0) {
    return (
      <Card>
        <EmptyState
          title="No reports"
          text="The moderation queue is empty. Player reports will appear here."
        />
      </Card>
    );
  }

  const openCount = reports.filter((r) => r.status === "open").length;

  return (
    <>
      {error && (
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}
      <p className="text-sm text-muted">
        {openCount} open report{openCount === 1 ? "" : "s"} · {reports.length}{" "}
        total shown
      </p>
      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead>
            <tr className="border-b border-white/10 text-xs uppercase tracking-wider text-muted">
              <th className="px-4 py-3">Report</th>
              <th className="px-4 py-3">Reported player</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Reported</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {reports.map((r) => {
              const busy = busyId === r.id;
              const isOpen = r.status === "open";
              return (
                <tr key={r.id} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-3">
                    <p className="font-medium text-cream">{r.reason}</p>
                    <p className="text-xs text-muted">
                      by @{r.reporter?.username ?? "unknown"}
                      {r.details ? ` · ${r.details}` : ""}
                    </p>
                    {r.messageBody && (
                      <p className="mt-1 max-w-md rounded-lg bg-white/5 px-2 py-1 text-xs text-cream/80 italic">
                        “{r.messageBody}”
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-cream">
                    {r.reported ? `@${r.reported.username ?? "—"}` : "—"}
                  </td>
                  <td className="px-4 py-3">{statusBadge(r.status)}</td>
                  <td className="px-4 py-3 text-muted">{fmtDate(r.created_at)}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!isOpen || busy}
                        loading={busy}
                        onClick={() => void act("review", r)}
                      >
                        Review
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={!isOpen || busy || !r.reported_user_id}
                        title={
                          r.reported_user_id
                            ? "Suspend the reported player and mark actioned"
                            : "No reported player on this report"
                        }
                        onClick={() => setConfirmAction(r)}
                      >
                        Action
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={!isOpen || busy}
                        onClick={() => void act("dismiss", r)}
                      >
                        Dismiss
                      </Button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      <Modal
        open={confirmAction !== null}
        onClose={() => setConfirmAction(null)}
        title="Take action on this report?"
      >
        <p className="text-sm text-muted">
          This will <strong className="text-cream">suspend</strong>{" "}
          {confirmAction?.reported
            ? `@${confirmAction.reported.username ?? "the reported player"}`
            : "the reported player"}{" "}
          and mark the report as actioned. The suspension is recorded in the
          moderation log and can be reversed from Players.
        </p>
        <div className="mt-4 flex gap-2">
          <Button
            variant="danger"
            disabled={busyId !== null}
            loading={busyId !== null}
            onClick={() =>
              confirmAction && void act("action", confirmAction)
            }
          >
            Suspend player &amp; mark actioned
          </Button>
          <Button
            variant="ghost"
            disabled={busyId !== null}
            onClick={() => setConfirmAction(null)}
          >
            Cancel
          </Button>
        </div>
      </Modal>
    </>
  );
}
