"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { LifeBuoy, MessageCircle, Plus } from "lucide-react";
import { getBrowserSupabase } from "@/lib/supabase";
import type { Conversation, Message, Profile } from "@/lib/types";
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Modal,
  Spinner,
} from "@/components/ui";

type ListItem = {
  conversation: Conversation;
  other: Profile | null;
  lastMessage: Message | null;
  unread: number;
};

function isOnline(lastSeenAt: string | null): boolean {
  if (!lastSeenAt) return false;
  return Date.now() - new Date(lastSeenAt).getTime() < 5 * 60 * 1000;
}

function MessagesInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const withUserId = searchParams.get("with");

  const [userId, setUserId] = useState<string | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [configured, setConfigured] = useState(true);
  const [items, setItems] = useState<ListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [newOpen, setNewOpen] = useState(false);
  const [friendQuery, setFriendQuery] = useState("");
  const [friends, setFriends] = useState<Profile[]>([]);
  const [friendsLoading, setFriendsLoading] = useState(false);
  const [starting, setStarting] = useState<string | null>(null);

  useEffect(() => {
    const sb = getBrowserSupabase();
    if (!sb) {
      setConfigured(false);
      setAuthChecked(true);
      setLoading(false);
      return;
    }
    sb.auth.getUser().then(({ data }) => {
      setUserId(data.user?.id ?? null);
      setAuthChecked(true);
    });
  }, []);

  const loadConversations = useCallback(async (uid: string) => {
    const sb = getBrowserSupabase();
    if (!sb) return;
    setLoading(true);
    setError("");
    const { data: memberships, error: memErr } = await sb
      .from("conversation_members")
      .select("conversation_id, last_read_at, conversation:conversations(*)")
      .eq("user_id", uid)
      .order("conversation_id");
    if (memErr) {
      setError(memErr.message);
      setLoading(false);
      return;
    }
    const rows = (memberships ?? []) as {
      conversation_id: string;
      last_read_at: string | null;
      conversation: Conversation | null;
    }[];
    const built: ListItem[] = [];
    for (const row of rows) {
      const conv = row.conversation;
      if (!conv) continue;
      const [{ data: members }, { data: lastMsgs }, { data: unreadMsgs }] =
        await Promise.all([
          sb
            .from("conversation_members")
            .select("user_id, profile:profiles(*)")
            .eq("conversation_id", conv.id),
          sb
            .from("messages")
            .select("*")
            .eq("conversation_id", conv.id)
            .is("deleted_at", null)
            .order("created_at", { ascending: false })
            .limit(1),
          sb
            .from("messages")
            .select("id")
            .eq("conversation_id", conv.id)
            .neq("sender_id", uid)
            .is("deleted_at", null)
            .gt(
              "created_at",
              row.last_read_at ?? "1970-01-01T00:00:00.000Z",
            ),
        ]);
      const otherMember = ((members ?? []) as {
        user_id: string;
        profile: Profile | null;
      }[]).find((m) => m.user_id !== uid);
      built.push({
        conversation: conv,
        other: otherMember?.profile ?? null,
        lastMessage: (lastMsgs?.[0] as Message | undefined) ?? null,
        unread: unreadMsgs?.length ?? 0,
      });
    }
    built.sort((a, b) => {
      const ta = a.lastMessage?.created_at ?? a.conversation.updated_at;
      const tb = b.lastMessage?.created_at ?? b.conversation.updated_at;
      return new Date(tb).getTime() - new Date(ta).getTime();
    });
    setItems(built);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (userId) void loadConversations(userId);
  }, [userId, loadConversations]);

  // ?with=<userId>: jump straight into (or create) a direct conversation.
  useEffect(() => {
    if (!userId || !withUserId) return;
    void startConversation(withUserId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, withUserId]);

  async function startConversation(friendId: string) {
    const sb = getBrowserSupabase();
    if (!sb || !userId || starting) return;
    setStarting(friendId);
    setError("");
    // Find an existing direct conversation containing both members.
    const { data: myMemberships } = await sb
      .from("conversation_members")
      .select("conversation_id, conversation:conversations!inner(id, type)")
      .eq("user_id", userId);
    let existingId: string | null = null;
    const directIds = ((myMemberships ?? []) as {
      conversation_id: string;
      conversation: { type: string } | null;
    }[])
      .filter((m) => m.conversation?.type === "direct")
      .map((m) => m.conversation_id);
    if (directIds.length > 0) {
      const { data: otherMembers } = await sb
        .from("conversation_members")
        .select("conversation_id")
        .in("conversation_id", directIds)
        .eq("user_id", friendId);
      if (otherMembers && otherMembers.length > 0) {
        existingId = otherMembers[0].conversation_id;
      }
    }
    if (existingId) {
      router.push(`/messages/${existingId}`);
      return;
    }
    const { data: conv, error: convErr } = await sb
      .from("conversations")
      .insert({ type: "direct", title: null })
      .select("id")
      .single();
    if (convErr || !conv) {
      setError(convErr?.message ?? "Could not start the conversation.");
      setStarting(null);
      return;
    }
    const { error: memErr } = await sb.from("conversation_members").insert([
      { conversation_id: conv.id, user_id: userId, role: "member" },
      { conversation_id: conv.id, user_id: friendId, role: "member" },
    ]);
    if (memErr) {
      setError(memErr.message);
      setStarting(null);
      return;
    }
    router.push(`/messages/${conv.id}`);
  }

  /**
   * Message the support team, Messenger-style: opens the player's existing
   * open support thread, or starts a new one (support conversation + ticket)
   * and opens it in the same chat view as friend conversations.
   */
  async function startSupportChat() {
    const sb = getBrowserSupabase();
    if (!sb || !userId || starting) return;
    setStarting("support");
    setError("");
    // Reuse an open support thread if the player already has one.
    const { data: openTickets } = await sb
      .from("support_tickets")
      .select("conversation_id")
      .eq("user_id", userId)
      .in("status", ["open", "pending"])
      .order("created_at", { ascending: false })
      .limit(1);
    const existingId = openTickets?.[0]?.conversation_id as string | undefined;
    if (existingId) {
      router.push(`/messages/${existingId}`);
      return;
    }
    // 1. Support conversation.
    const { data: conv, error: convErr } = await sb
      .from("conversations")
      .insert({ type: "support", title: "Support chat" })
      .select("id")
      .single();
    if (convErr || !conv) {
      setError(convErr?.message ?? "Could not start a support chat.");
      setStarting(null);
      return;
    }
    // 2. Player joins as the customer.
    const { error: memErr } = await sb.from("conversation_members").insert({
      conversation_id: conv.id,
      user_id: userId,
      role: "customer",
    });
    if (memErr) {
      setError(memErr.message);
      setStarting(null);
      return;
    }
    // 3. Ticket linked to the conversation, so admins see it in Messaging.
    const { error: ticketErr } = await sb.from("support_tickets").insert({
      user_id: userId,
      subject: "Support chat",
      status: "open",
      priority: "normal",
      conversation_id: conv.id,
    });
    if (ticketErr) {
      setError(ticketErr.message);
      setStarting(null);
      return;
    }
    router.push(`/messages/${conv.id}`);
  }

  async function loadFriends() {
    const sb = getBrowserSupabase();
    if (!sb || !userId) return;
    setFriendsLoading(true);
    const { data } = await sb
      .from("friendships")
      .select("friend:profiles!friendships_friend_id_fkey(*)")
      .eq("user_id", userId);
    setFriends(
      ((data ?? []) as { friend: Profile | null }[])
        .map((r) => r.friend)
        .filter((p): p is Profile => p !== null),
    );
    setFriendsLoading(false);
  }

  if (!authChecked || loading) {
    return (
      <main className="mx-auto flex min-h-screen max-w-3xl items-center justify-center px-4">
        <Spinner />
      </main>
    );
  }

  if (!configured) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <Card>Set Supabase environment variables to use messages.</Card>
      </main>
    );
  }

  if (!userId) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <Card>
          <EmptyState
            icon={<MessageCircle size={32} />}
            title="Sign in to see your messages"
            text="You need an account to send and receive private messages."
            action={<Button onClick={() => router.push("/")}>Go to sign in</Button>}
          />
        </Card>
      </main>
    );
  }

  const visibleFriends = friends.filter((f) =>
    f.username.toLowerCase().includes(friendQuery.toLowerCase()),
  );

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="font-display text-2xl font-bold text-cream">Messages</h1>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => void startSupportChat()}
            disabled={starting === "support"}
          >
            <LifeBuoy size={16} /> Message Support
          </Button>
          <Button
            onClick={() => {
              setNewOpen(true);
              void loadFriends();
            }}
          >
            <Plus size={16} /> New message
          </Button>
        </div>
      </div>

      {error && (
        <p className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2 text-sm text-red-300">
          {error}
        </p>
      )}

      {items.length === 0 ? (
        <Card>
          <EmptyState
            icon={<MessageCircle size={32} />}
            title="No conversations yet"
            text="Message a friend to start a private conversation, or message the support team for help."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button
                  variant="outline"
                  onClick={() => void startSupportChat()}
                  disabled={starting === "support"}
                >
                  <LifeBuoy size={16} /> Message Support
                </Button>
                <Button
                  onClick={() => {
                    setNewOpen(true);
                    void loadFriends();
                  }}
                >
                  <Plus size={16} /> New message
                </Button>
              </div>
            }
          />
        </Card>
      ) : (
        <div className="flex flex-col gap-2">
          {items.map(({ conversation, other, lastMessage, unread }) => (
            <button
              key={conversation.id}
              onClick={() => router.push(`/messages/${conversation.id}`)}
              className="flex items-center gap-3 rounded-xl border border-gold/20 bg-panel p-4 text-left transition hover:border-gold/50"
            >
              <div className="relative">
                <Avatar
                  src={other?.avatar_url}
                  emoji={other?.avatar_emoji}
                  name={other?.username ?? conversation.title ?? "Support"}
                  size="lg"
                />
                {other && (
                  <span
                    className={`absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full border-2 border-panel ${
                      isOnline(other.last_seen_at) ? "bg-emerald-500" : "bg-white/30"
                    }`}
                  />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate font-semibold text-cream">
                    {other?.username ?? conversation.title ?? "Support chat"}
                  </p>
                  {conversation.type === "support" && (
                    <Badge variant="gold">Support</Badge>
                  )}
                  {unread > 0 && <Badge variant="green">{unread} new</Badge>}
                </div>
                <p className="truncate text-sm text-muted">
                  {lastMessage
                    ? lastMessage.message_type === "image"
                      ? "📷 Photo"
                      : lastMessage.message_type === "voice"
                        ? "🎙 Voice message"
                        : lastMessage.body
                    : "No messages yet"}
                </p>
              </div>
              {lastMessage && (
                <span className="shrink-0 text-xs text-muted">
                  {new Date(lastMessage.created_at).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                  })}
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      <Modal open={newOpen} onClose={() => setNewOpen(false)} title="New message">
        <button
          onClick={() => void startSupportChat()}
          disabled={starting === "support"}
          className="mb-4 flex w-full items-center gap-3 rounded-lg border border-gold/40 bg-gold/10 px-3 py-2.5 text-left transition hover:border-gold/60 disabled:opacity-50"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gold/20 text-gold">
            <LifeBuoy size={18} />
          </span>
          <span className="flex-1">
            <span className="block font-semibold text-cream">Support team</span>
            <span className="block text-xs text-muted">
              Message the admin team, just like messaging a friend.
            </span>
          </span>
          {starting === "support" && <Spinner size={16} />}
        </button>
        <Field label="Choose a friend" htmlFor="friend-filter">
          <Input
            id="friend-filter"
            value={friendQuery}
            onChange={(e) => setFriendQuery(e.target.value)}
            placeholder="Filter friends…"
          />
        </Field>
        {friendsLoading ? (
          <div className="flex justify-center py-6">
            <Spinner />
          </div>
        ) : visibleFriends.length === 0 ? (
          <p className="py-4 text-sm text-muted">
            No friends match. Add friends on the Friends page first.
          </p>
        ) : (
          <ul className="mt-4 flex max-h-80 flex-col gap-2 overflow-y-auto">
            {visibleFriends.map((f) => (
              <li key={f.id}>
                <button
                  onClick={() => void startConversation(f.id)}
                  disabled={starting === f.id}
                  className="flex w-full items-center gap-3 rounded-lg border border-white/10 bg-charcoal px-3 py-2 text-left transition hover:border-gold/50 disabled:opacity-50"
                >
                  <Avatar src={f.avatar_url} emoji={f.avatar_emoji} name={f.username} />
                  <span className="flex-1 truncate font-semibold text-cream">
                    {f.username}
                  </span>
                  {starting === f.id && <Spinner size={16} />}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </main>
  );
}

export default function MessagesPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto flex min-h-screen max-w-3xl items-center justify-center px-4">
          <Spinner />
        </main>
      }
    >
      <MessagesInner />
    </Suspense>
  );
}
