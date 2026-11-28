import { getService } from "../_helpers";
import ReportsManager from "./ReportsManager";
import { Card, EmptyState } from "@/components/ui";
import { fmtDate, timeAgo } from "../_format";
import type { ModerationLog, Profile, Report } from "@/lib/types";

export type ReportRow = Report & {
  reporter: Profile | null;
  reported: Profile | null;
  messageBody: string | null;
};

export default async function AdminReportsPage() {
  const service = getService();
  if (!service) {
    return (
      <Card>
        <EmptyState
          title="Supabase is not configured"
          text="The moderation queue needs the Supabase service key on the server."
        />
      </Card>
    );
  }

  const [{ data: reports, error }, { data: logs }] = await Promise.all([
    service
      .from("reports")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50),
    service
      .from("moderation_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(25),
  ]);

  const reportRows = (reports ?? []) as Report[];
  const userIds = [
    ...new Set(
      reportRows.flatMap((r) => [r.reporter_id, r.reported_user_id, r.reviewed_by]),
    ),
  ].filter((id): id is string => Boolean(id));
  const messageIds = [
    ...new Set(reportRows.map((r) => r.message_id).filter(Boolean)),
  ] as string[];

  const [{ data: profiles }, { data: messages }] = await Promise.all([
    userIds.length > 0
      ? service.from("profiles").select("*").in("id", userIds)
      : Promise.resolve({ data: [] as Profile[] }),
    messageIds.length > 0
      ? service.from("messages").select("id, body").in("id", messageIds)
      : Promise.resolve({ data: [] as { id: string; body: string }[] }),
  ]);
  const profileById = new Map(
    ((profiles ?? []) as Profile[]).map((p) => [p.id, p]),
  );
  const messageById = new Map(
    (messages ?? []).map((m) => [m.id, m.body as string]),
  );

  const rows: ReportRow[] = reportRows.map((r) => ({
    ...r,
    reporter: profileById.get(r.reporter_id) ?? null,
    reported: r.reported_user_id
      ? (profileById.get(r.reported_user_id) ?? null)
      : null,
    messageBody: r.message_id ? (messageById.get(r.message_id) ?? null) : null,
  }));

  const logRows = (logs ?? []) as ModerationLog[];
  const logAdminIds = [...new Set(logRows.map((l) => l.admin_id))];
  const { data: logAdmins } =
    logAdminIds.length > 0
      ? await service.from("profiles").select("id, username").in("id", logAdminIds)
      : { data: [] as { id: string; username: string | null }[] };
  const logAdminName = new Map(
    (logAdmins ?? []).map((p) => [p.id, p.username ?? "Admin"]),
  );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="font-display text-xl font-bold text-cream">
          Reports &amp; moderation
        </h2>
        <p className="text-sm text-muted">
          Player reports, oldest first in review order below. Acting on a
          report suspends the reported player and records the action.
        </p>
      </div>

      {error ? (
        <Card>
          <EmptyState title="Could not load reports" text={error.message} />
        </Card>
      ) : (
        <ReportsManager reports={rows} />
      )}

      <Card>
        <h3 className="font-display text-lg font-bold text-cream">
          Moderation audit log
        </h3>
        <p className="text-xs text-muted">
          Every sensitive admin action, most recent first.
        </p>
        {logRows.length === 0 ? (
          <EmptyState
            title="No moderation actions yet"
            text="Suspensions, role changes, content edits and ticket actions will be recorded here."
          />
        ) : (
          <ul className="mt-4 flex flex-col divide-y divide-white/5">
            {logRows.map((l) => (
              <li key={l.id} className="flex items-start justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-cream">{l.action}</p>
                  <p className="text-xs text-muted">
                    by {logAdminName.get(l.admin_id) ?? "Admin"}
                    {l.target_type ? ` · ${l.target_type}` : ""}
                    {l.details ? ` · ${JSON.stringify(l.details)}` : ""}
                  </p>
                </div>
                <span className="shrink-0 text-xs text-muted">
                  {timeAgo(l.created_at)} · {fmtDate(l.created_at)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
