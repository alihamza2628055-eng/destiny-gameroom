import Link from "next/link";
import { MessageSquare } from "lucide-react";
import { Avatar, Badge, Card, EmptyState } from "@/components/ui";
import {
  escapeIlike,
  getAdminIds,
  getService,
  timeAgo,
  unreadCountsForConversations,
} from "../_helpers";
import type { Conversation, Message, Profile } from "@/lib/types";

export default async function AdminMessagesPage({
  searchParams,
}: {
  searchParams?: Promise<{ q?: string }>;
}) {
  const q = (await searchParams)?.q?.trim() ?? "";
  const service = getService();

  if (!service) {
    return (
      <Card>
        <EmptyState
          title="Supabase is not configured"
          text="Messaging needs the Supabase service key on the server."
        />
      </Card>
    );
  }

  // If searching, narrow the conversation set first.
  let allowedIds: Set<string> | null = null;
  if (q) {
    allowedIds = new Set<string>();
    const pattern = `%${escapeIlike(q)}%`;
    const [{ data: matchingMessages }, { data: matchingProfiles }] =
      await Promise.all([
        service
          .from("messages")
          .select("conversation_id")
          .ilike("body", pattern)
          .limit(200),
        service
          .from("profiles")
          .select("id")
          .ilike("username", pattern)
          .limit(50),
      ]);
    for (const m of matchingMessages ?? []) {
      allowedIds.add(m.conversation_id);
    }
    const profileIds = (matchingProfiles ?? []).map((p) => p.id);
    if (profileIds.length > 0) {
      const { data: memberRows } = await service
        .from("conversation_members")
        .select("conversation_id")
        .in("user_id", profileIds)
        .limit(200);
      for (const r of memberRows ?? []) allowedIds.add(r.conversation_id);
    }
  }

  let convQuery = service
    .from("conversations")
    .select("*")
    .order("updated_at", { ascending: false })
    .limit(50);
  if (allowedIds) {
    const ids = [...allowedIds];
    if (ids.length === 0) {
      return (
        <MessagesShell q={q}>
          <Card>
            <EmptyState
              title="No conversations match your search"
              text={`Nothing found for “${q}”. Try a username or a word from a message.`}
            />
          </Card>
        </MessagesShell>
      );
    }
    convQuery = convQuery.in("id", ids);
  }
  const { data: conversations, error } = await convQuery;
  const convs = (conversations ?? []) as Conversation[];
  const convIds = convs.map((c) => c.id);

  const [{ data: memberRows }, { data: lastMessages }, unread] =
    await Promise.all([
      convIds.length > 0
        ? service
            .from("conversation_members")
            .select("conversation_id, user_id")
            .in("conversation_id", convIds)
        : Promise.resolve({ data: [] as { conversation_id: string; user_id: string }[] }),
      convIds.length > 0
        ? service
            .from("messages")
            .select("*")
            .in("conversation_id", convIds)
            .is("deleted_at", null)
            .order("created_at", { ascending: false })
            .limit(500)
        : Promise.resolve({ data: [] as Message[] }),
      convIds.length > 0
        ? unreadCountsForConversations(
            service,
            convIds,
            await getAdminIds(service),
          )
        : Promise.resolve(new Map<string, number>()),
    ]);

  const memberUserIds = [
    ...new Set((memberRows ?? []).map((r) => r.user_id)),
  ];
  const { data: memberProfiles } =
    memberUserIds.length > 0
      ? await service.from("profiles").select("*").in("id", memberUserIds)
      : { data: [] as Profile[] };
  const profileById = new Map(
    ((memberProfiles ?? []) as Profile[]).map((p) => [p.id, p]),
  );

  const membersByConv = new Map<string, Profile[]>();
  for (const row of memberRows ?? []) {
    const profile = profileById.get(row.user_id);
    if (!profile) continue;
    const list = membersByConv.get(row.conversation_id) ?? [];
    list.push(profile);
    membersByConv.set(row.conversation_id, list);
  }
  const lastByConv = new Map<string, Message>();
  for (const m of (lastMessages ?? []) as Message[]) {
    if (!lastByConv.has(m.conversation_id)) lastByConv.set(m.conversation_id, m);
  }

  // Support tickets for these conversations (subject + status).
  const { data: tickets } =
    convIds.length > 0
      ? await service
          .from("support_tickets")
          .select("conversation_id, subject, status, guest_name, guest_email")
          .in("conversation_id", convIds)
      : { data: [] };
  const ticketByConv = new Map(
    (tickets ?? []).map((t) => [t.conversation_id as string, t]),
  );

  return (
    <MessagesShell q={q}>
      {error ? (
        <Card>
          <EmptyState title="Could not load conversations" text={error.message} />
        </Card>
      ) : convs.length === 0 ? (
        <Card>
          <EmptyState
            title="No conversations yet"
            text="Direct messages and support threads will appear here."
          />
        </Card>
      ) : (
        <Card className="p-0">
          <ul className="divide-y divide-white/5">
            {convs.map((c) => {
              const members = membersByConv.get(c.id) ?? [];
              const last = lastByConv.get(c.id);
              const ticket = ticketByConv.get(c.id);
              const unreadCount = unread.get(c.id) ?? 0;
              const names =
                members
                  .map((m) => m.username ?? m.full_name ?? "—")
                  .filter(Boolean)
                  .slice(0, 3)
                  .join(", ") || "No participants";
              return (
                <li key={c.id}>
                  <Link
                    href={`/admin/messages/${c.id}`}
                    className="flex items-center gap-3 px-4 py-3 transition hover:bg-white/[0.03]"
                  >
                    <Avatar
                      src={members[0]?.avatar_url}
                      emoji={members[0]?.avatar_emoji}
                      name={members[0]?.username ?? members[0]?.full_name}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2 text-sm font-medium text-cream">
                        <span className="truncate">
                          {c.type === "support"
                            ? ticket?.subject ??
                              `Support: ${ticket?.guest_name ?? names}`
                            : c.title ?? names}
                        </span>
                        <Badge variant={c.type === "support" ? "gold" : "muted"}>
                          {c.type}
                        </Badge>
                        {ticket && (
                          <Badge
                            variant={
                              ticket.status === "open"
                                ? "red"
                                : ticket.status === "closed"
                                  ? "muted"
                                  : "green"
                            }
                          >
                            {ticket.status}
                          </Badge>
                        )}
                        {unreadCount > 0 && (
                          <Badge variant="red">{unreadCount} unread</Badge>
                        )}
                      </p>
                      <p className="truncate text-sm text-muted">
                        {last ? last.body : "No messages yet"}
                      </p>
                      <p className="text-xs text-muted">
                        {names} · {timeAgo(last?.created_at ?? c.updated_at)}
                      </p>
                    </div>
                    <MessageSquare size={16} className="shrink-0 text-muted" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </MessagesShell>
  );
}

function MessagesShell({
  q,
  children,
}: {
  q: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="font-display text-xl font-bold text-cream">Messaging</h2>
        <p className="text-sm text-muted">
          All direct and support conversations. Admins can read every
          conversation. Search by username or message text.
        </p>
      </div>
      <form method="get" className="flex gap-2">
        <input
          name="q"
          defaultValue={q}
          placeholder="Search by username or message text…"
          className="w-full max-w-md rounded-lg border border-white/15 bg-charcoal px-3 py-2.5 text-sm text-cream placeholder:text-muted/60 outline-none focus:border-gold/60 focus:ring-1 focus:ring-gold/40"
        />
        <button
          type="submit"
          className="rounded-lg bg-gradient-to-r from-gold-dark via-gold-light to-gold-dark px-4 py-2.5 text-sm font-semibold text-charcoal hover:brightness-110"
        >
          Search
        </button>
        {q && (
          <a
            href="/admin/messages"
            className="rounded-lg border border-gold/40 px-4 py-2.5 text-sm text-gold hover:bg-gold/10"
          >
            Clear
          </a>
        )}
      </form>
      {children}
    </div>
  );
}
