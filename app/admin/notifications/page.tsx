import { getService } from "../_helpers";
import NotificationComposer from "./NotificationComposer";
import { Badge, Card, EmptyState } from "@/components/ui";
import { fmtDate } from "../_format";
import type { Notification, Profile } from "@/lib/types";

export default async function AdminNotificationsPage() {
  const service = getService();
  if (!service) {
    return (
      <Card>
        <EmptyState
          title="Supabase is not configured"
          text="Notifications need the Supabase service key on the server."
        />
      </Card>
    );
  }
  const { data, error } = await service
    .from("notifications")
    .select("*")
    .order("sent_at", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(30);

  const rows = (data ?? []) as Notification[];
  const senderIds = [...new Set(rows.map((r) => r.sent_by).filter(Boolean))] as string[];
  const { data: senders } =
    senderIds.length > 0
      ? await service.from("profiles").select("id, username").in("id", senderIds)
      : { data: [] as Pick<Profile, "id" | "username">[] };
  const senderName = new Map(
    ((senders ?? []) as Pick<Profile, "id" | "username">[]).map((p) => [
      p.id,
      p.username ?? "Admin",
    ]),
  );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="font-display text-xl font-bold text-cream">Notifications</h2>
        <p className="text-sm text-muted">
          Send a push broadcast to players. Delivery is handled by the push
          service (<code className="text-gold">POST /api/push/send</code>); if
          push is not configured, sending will fail with a clear error and
          nothing is recorded as sent.
        </p>
      </div>

      <NotificationComposer />

      <Card>
        <h3 className="font-display text-lg font-bold text-cream">
          Delivery records
        </h3>
        <p className="text-xs text-muted">
          Past broadcasts from the notifications table.
        </p>
        {error ? (
          <EmptyState title="Could not load delivery records" text={error.message} />
        ) : rows.length === 0 ? (
          <EmptyState
            title="No notifications sent yet"
            text="Broadcasts you send will be recorded here."
          />
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-white/10 text-xs uppercase tracking-wider text-muted">
                  <th className="px-2 py-2">Title</th>
                  <th className="px-2 py-2">Audience</th>
                  <th className="px-2 py-2">Sent at</th>
                  <th className="px-2 py-2">Delivered</th>
                  <th className="px-2 py-2">Sent by</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {rows.map((n) => (
                  <tr key={n.id}>
                    <td className="px-2 py-2">
                      <p className="font-medium text-cream">{n.title}</p>
                      <p className="max-w-xs truncate text-xs text-muted">
                        {n.body}
                      </p>
                    </td>
                    <td className="px-2 py-2">
                      <Badge variant="muted">
                        {n.target_audience}
                        {n.target_user_ids?.length
                          ? ` (${n.target_user_ids.length})`
                          : ""}
                      </Badge>
                    </td>
                    <td className="px-2 py-2 text-muted">
                      {n.sent_at ? fmtDate(n.sent_at) : "Not sent yet"}
                    </td>
                    <td className="px-2 py-2 text-cream">{n.delivery_count}</td>
                    <td className="px-2 py-2 text-muted">
                      {n.sent_by ? senderName.get(n.sent_by) ?? "—" : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
