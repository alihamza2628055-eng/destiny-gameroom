import Link from "next/link";
import { Flag, Inbox, UserPlus, Users } from "lucide-react";
import { Avatar, Badge, Card, EmptyState } from "@/components/ui";
import {
  fmtDate,
  getAdminIds,
  getService,
  isOnline,
  timeAgo,
  unreadCountsForConversations,
} from "./_helpers";
import type { ModerationLog, Profile } from "@/lib/types";

type ActivityItem = {
  id: string;
  kind: "log" | "player";
  title: string;
  detail: string;
  createdAt: string;
};

export default async function AdminOverviewPage() {
  const service = getService();
  if (!service) {
    return (
      <Card>
        <EmptyState
          title="Supabase is not configured"
          text="The admin dashboard needs the Supabase URL and service key on the server. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY and reload."
        />
      </Card>
    );
  }

  const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  const [
    { count: totalPlayers },
    { count: onlinePlayers },
    { count: newPlayers },
    { count: openTickets },
    { count: pendingTickets },
    { data: logs },
    { data: newestProfiles },
    { data: supportTickets },
  ] = await Promise.all([
    service.from("profiles").select("id", { count: "exact", head: true }),
    service
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .gt("last_seen_at", fiveMinAgo),
    service
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .gte("created_at", sevenDaysAgo),
    service
      .from("support_tickets")
      .select("id", { count: "exact", head: true })
      .eq("status", "open"),
    service
      .from("support_tickets")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending"),
    service
      .from("moderation_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(10),
    service
      .from("profiles")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(5),
    service
      .from("support_tickets")
      .select("id, conversation_id, status")
      .in("status", ["open", "pending"]),
  ]);

  // Unread support messages: non-admin messages in open/pending support
  // conversations that arrived after the last admin reply there.
  let unreadSupportMessages = 0;
  const supportConvIds = (supportTickets ?? [])
    .map((t) => t.conversation_id)
    .filter((id): id is string => Boolean(id));
  if (supportConvIds.length > 0) {
    const adminIds = await getAdminIds(service);
    const counts = await unreadCountsForConversations(
      service,
      supportConvIds,
      adminIds,
    );
    unreadSupportMessages = [...counts.values()].reduce((a, b) => a + b, 0);
  }
  const unreadSupportTotal =
    (openTickets ?? 0) + (pendingTickets ?? 0) + unreadSupportMessages;

  const logRows = (logs ?? []) as ModerationLog[];
  const newRows = (newestProfiles ?? []) as Profile[];

  // Admin display names for the activity list.
  const adminIds = [...new Set(logRows.map((l) => l.admin_id))];
  const { data: adminProfiles } =
    adminIds.length > 0
      ? await service.from("profiles").select("id, username").in("id", adminIds)
      : { data: [] as { id: string; username: string | null }[] };
  const adminName = new Map(
    (adminProfiles ?? []).map((p) => [p.id, p.username ?? "Admin"]),
  );

  const activity: ActivityItem[] = [
    ...logRows.map((l) => ({
      id: `log-${l.id}`,
      kind: "log" as const,
      title: l.action,
      detail: `by ${adminName.get(l.admin_id) ?? "Admin"}${
        l.target_type ? ` · ${l.target_type}` : ""
      }`,
      createdAt: l.created_at,
    })),
    ...newRows.map((p) => ({
      id: `player-${p.id}`,
      kind: "player" as const,
      title: `New player: ${p.username ?? p.full_name ?? "unknown"}`,
      detail: p.full_name ? p.full_name : "No display name",
      createdAt: p.created_at,
    })),
  ]
    .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))
    .slice(0, 12);

  const stats = [
    {
      label: "Total players",
      value: totalPlayers ?? 0,
      icon: Users,
      href: "/admin/players",
    },
    {
      label: "Online now",
      value: onlinePlayers ?? 0,
      icon: Users,
      hint: "seen in the last 5 minutes",
      href: "/admin/players",
    },
    {
      label: "New in last 7 days",
      value: newPlayers ?? 0,
      icon: UserPlus,
      href: "/admin/players",
    },
    {
      label: "Unread support",
      value: unreadSupportTotal,
      icon: Inbox,
      hint: `${openTickets ?? 0} open tickets, ${pendingTickets ?? 0} pending, ${unreadSupportMessages} unread messages`,
      href: "/admin/messages",
    },
    {
      label: "Pending support requests",
      value: openTickets ?? 0,
      icon: Flag,
      hint: "tickets with status open",
      href: "/admin/messages",
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {stats.map((s) => (
          <Link key={s.label} href={s.href}>
            <Card className="h-full transition hover:border-gold/50">
              <div className="flex items-center gap-2 text-gold">
                <s.icon size={18} />
                <p className="text-xs font-semibold uppercase tracking-wider">
                  {s.label}
                </p>
              </div>
              <p className="mt-2 font-display text-3xl font-bold text-cream">
                {s.value}
              </p>
              {s.hint && <p className="mt-1 text-xs text-muted">{s.hint}</p>}
            </Card>
          </Link>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="font-display text-lg font-bold text-cream">
            Recent activity
          </h2>
          <p className="text-xs text-muted">
            Latest moderation actions and newest registrations.
          </p>
          {activity.length === 0 ? (
            <EmptyState
              title="No activity yet"
              text="Moderation actions and new registrations will show up here."
            />
          ) : (
            <ul className="mt-4 flex flex-col divide-y divide-white/5">
              {activity.map((item) => (
                <li key={item.id} className="flex items-start justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-cream">
                      {item.title}
                    </p>
                    <p className="text-xs text-muted">{item.detail}</p>
                  </div>
                  <span className="shrink-0 text-xs text-muted">
                    {timeAgo(item.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <h2 className="font-display text-lg font-bold text-cream">
            Newest players
          </h2>
          <p className="text-xs text-muted">Most recent registrations.</p>
          {newRows.length === 0 ? (
            <EmptyState
              title="No players yet"
              text="New registrations will appear here."
            />
          ) : (
            <ul className="mt-4 flex flex-col divide-y divide-white/5">
              {newRows.map((p) => (
                <li key={p.id} className="flex items-center gap-3 py-2.5">
                  <Avatar
                    src={p.avatar_url}
                    emoji={p.avatar_emoji}
                    name={p.username ?? p.full_name}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 truncate text-sm font-medium text-cream">
                      {p.username ?? "—"}
                      {isOnline(p.last_seen_at) && (
                        <span
                          className="inline-block h-2 w-2 rounded-full bg-emerald-400"
                          title="Online now"
                        />
                      )}
                    </p>
                    <p className="truncate text-xs text-muted">
                      {p.full_name ?? "No display name"}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <Badge variant={p.status === "suspended" ? "red" : "green"}>
                      {p.status}
                    </Badge>
                    <p className="mt-1 text-xs text-muted">
                      {fmtDate(p.created_at)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4">
            <Link
              href="/admin/players"
              className="text-sm font-medium text-gold hover:underline"
            >
              View all players →
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
}
