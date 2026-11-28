"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, UserPlus, Users } from "lucide-react";
import { getBrowserSupabase } from "@/lib/supabase";
import type { FriendRequest, Profile } from "@/lib/types";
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
import FriendCard, { isOnline } from "@/components/FriendCard";

type IncomingRequest = FriendRequest & { sender: Profile | null };
type OutgoingRequest = FriendRequest & { receiver: Profile | null };

/** Friends: search players, incoming/outgoing requests, friends list. */
export default function FriendsPage() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [configured, setConfigured] = useState(true);

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Profile[]>([]);
  const [searching, setSearching] = useState(false);
  const [pendingSentIds, setPendingSentIds] = useState<Set<string>>(new Set());

  const [incoming, setIncoming] = useState<IncomingRequest[]>([]);
  const [outgoing, setOutgoing] = useState<OutgoingRequest[]>([]);
  const [friends, setFriends] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<Profile | null>(null);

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

  const loadAll = useCallback(async (uid: string) => {
    const sb = getBrowserSupabase();
    if (!sb) return;
    setLoading(true);
    setError("");
    const [inc, out, fr] = await Promise.all([
      sb
        .from("friend_requests")
        .select("*, sender:profiles!friend_requests_sender_id_fkey(*)")
        .eq("receiver_id", uid)
        .eq("status", "pending")
        .order("created_at", { ascending: false }),
      sb
        .from("friend_requests")
        .select("*, receiver:profiles!friend_requests_receiver_id_fkey(*)")
        .eq("sender_id", uid)
        .eq("status", "pending")
        .order("created_at", { ascending: false }),
      sb
        .from("friendships")
        .select("friend_id, friend:profiles!friendships_friend_id_fkey(*)")
        .eq("user_id", uid),
    ]);
    if (inc.error) setError(inc.error.message);
    else setIncoming((inc.data ?? []) as IncomingRequest[]);
    if (out.error) setError(out.error.message);
    else {
      setOutgoing((out.data ?? []) as OutgoingRequest[]);
      setPendingSentIds(
        new Set((out.data ?? []).map((r: FriendRequest) => r.receiver_id)),
      );
    }
    if (fr.error) setError(fr.error.message);
    else {
      setFriends(
        ((fr.data ?? []) as { friend: Profile | null }[])
          .map((row) => row.friend)
          .filter((p): p is Profile => p !== null),
      );
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (userId) void loadAll(userId);
  }, [userId, loadAll]);

  async function searchPlayers() {
    const sb = getBrowserSupabase();
    if (!sb || !userId || query.trim().length < 2) {
      setResults([]);
      return;
    }
    setSearching(true);
    setError("");
    const friendIds = new Set(friends.map((f) => f.id));
    const { data, error: err } = await sb
      .from("profiles")
      .select("*")
      .eq("status", "active")
      .ilike("username", `%${query.trim()}%`)
      .limit(20);
    if (err) {
      setError(err.message);
      setResults([]);
    } else {
      setResults(
        (data ?? []).filter((p) => p.id !== userId && !friendIds.has(p.id)),
      );
    }
    setSearching(false);
  }

  async function sendRequest(target: Profile) {
    const sb = getBrowserSupabase();
    if (!sb || !userId) return;
    setBusyId(target.id);
    setError("");
    const { error: err } = await sb.from("friend_requests").insert({
      sender_id: userId,
      receiver_id: target.id,
      status: "pending",
    });
    if (err) setError(err.message);
    else {
      setPendingSentIds((prev) => new Set(prev).add(target.id));
      setNotice(`Friend request sent to ${target.username}.`);
    }
    setBusyId(null);
  }

  async function acceptRequest(req: IncomingRequest) {
    const sb = getBrowserSupabase();
    if (!sb || !userId) return;
    setBusyId(req.id);
    setError("");
    // 1. Mark the request accepted.
    const { error: statusErr } = await sb
      .from("friend_requests")
      .update({ status: "accepted" })
      .eq("id", req.id);
    if (statusErr) {
      setError(statusErr.message);
      setBusyId(null);
      return;
    }
    // 2. Insert both friendship rows; roll back fully on any failure so
    //    we never leave a half-accepted state.
    const { error: firstErr } = await sb
      .from("friendships")
      .insert({ user_id: userId, friend_id: req.sender_id });
    if (firstErr) {
      await sb
        .from("friend_requests")
        .update({ status: "pending" })
        .eq("id", req.id);
      setError(firstErr.message);
      setBusyId(null);
      return;
    }
    const { error: secondErr } = await sb
      .from("friendships")
      .insert({ user_id: req.sender_id, friend_id: userId });
    if (secondErr) {
      await sb
        .from("friendships")
        .delete()
        .eq("user_id", userId)
        .eq("friend_id", req.sender_id);
      await sb
        .from("friend_requests")
        .update({ status: "pending" })
        .eq("id", req.id);
      setError(`Could not complete the request: ${secondErr.message}`);
      setBusyId(null);
      return;
    }
    setNotice("Friend request accepted.");
    await loadAll(userId);
    setBusyId(null);
  }

  async function rejectRequest(req: IncomingRequest) {
    const sb = getBrowserSupabase();
    if (!sb || !userId) return;
    setBusyId(req.id);
    const { error: err } = await sb
      .from("friend_requests")
      .update({ status: "rejected" })
      .eq("id", req.id);
    if (err) setError(err.message);
    else await loadAll(userId);
    setBusyId(null);
  }

  async function cancelRequest(req: OutgoingRequest) {
    const sb = getBrowserSupabase();
    if (!sb || !userId) return;
    setBusyId(req.id);
    const { error: err } = await sb.from("friend_requests").delete().eq("id", req.id);
    if (err) setError(err.message);
    else await loadAll(userId);
    setBusyId(null);
  }

  async function messageFriend(friend: Profile) {
    router.push(`/messages?with=${friend.id}`);
  }

  async function removeFriend(friend: Profile) {
    const sb = getBrowserSupabase();
    if (!sb || !userId) return;
    setBusyId(friend.id);
    const { error: err } = await sb
      .from("friendships")
      .delete()
      .or(
        `and(user_id.eq.${userId},friend_id.eq.${friend.id}),and(user_id.eq.${friend.id},friend_id.eq.${userId})`,
      );
    if (err) setError(err.message);
    else {
      setNotice(`${friend.username} removed from your friends.`);
      await loadAll(userId);
    }
    setRemoveTarget(null);
    setBusyId(null);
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
        <Card>Set Supabase environment variables to use friends.</Card>
      </main>
    );
  }

  if (!userId) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <Card>
          <EmptyState
            icon={<Users size={32} />}
            title="Sign in to see your friends"
            text="You need an account to add friends and chat with other players."
            action={
              <Button onClick={() => router.push("/")}>Go to sign in</Button>
            }
          />
        </Card>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="font-display text-2xl font-bold text-cream">Friends</h1>
        <Button variant="ghost" size="sm" onClick={() => router.push("/messages")}>
          Messages
        </Button>
      </div>

      {error && (
        <p className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2 text-sm text-red-300">
          {error}
        </p>
      )}
      {notice && (
        <p className="mb-4 rounded-lg border border-gold/40 bg-gold/10 px-4 py-2 text-sm text-gold-light">
          {notice}
          <button onClick={() => setNotice("")} className="float-right">×</button>
        </p>
      )}

      {/* Search players */}
      <Card className="mb-6">
        <h2 className="mb-3 flex items-center gap-2 font-display text-lg font-bold text-cream">
          <Search size={18} className="text-gold" /> Find players
        </h2>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void searchPlayers();
          }}
        >
          <Field label="Search by username" htmlFor="friend-search">
            <Input
              id="friend-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Type at least 2 characters…"
              className="flex-1"
            />
          </Field>
          <Button type="submit" loading={searching} className="self-end">
            Search
          </Button>
        </form>
        {results.length > 0 && (
          <ul className="mt-4 flex flex-col gap-2">
            {results.map((p) => (
              <li
                key={p.id}
                className="flex items-center gap-3 rounded-lg border border-white/10 bg-charcoal px-3 py-2"
              >
                <Avatar src={p.avatar_url} emoji={p.avatar_emoji} name={p.username} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-cream">{p.username}</p>
                  <p className="text-xs text-muted">
                    {isOnline(p.last_seen_at) ? "Online now" : "Offline"}
                  </p>
                </div>
                {pendingSentIds.has(p.id) ? (
                  <Badge variant="gold">Request pending</Badge>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    loading={busyId === p.id}
                    onClick={() => void sendRequest(p)}
                  >
                    <UserPlus size={14} /> Send Request
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {query.trim().length >= 2 && !searching && results.length === 0 && (
          <p className="mt-3 text-sm text-muted">No players found.</p>
        )}
      </Card>

      {/* Incoming requests */}
      <Card className="mb-6">
        <h2 className="mb-3 font-display text-lg font-bold text-cream">
          Incoming requests {incoming.length > 0 && <Badge variant="gold">{incoming.length}</Badge>}
        </h2>
        {incoming.length === 0 ? (
          <p className="text-sm text-muted">No pending friend requests.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {incoming.map((req) => (
              <li
                key={req.id}
                className="flex items-center gap-3 rounded-lg border border-white/10 bg-charcoal px-3 py-2"
              >
                <Avatar
                  src={req.sender?.avatar_url}
                  emoji={req.sender?.avatar_emoji}
                  name={req.sender?.username}
                />
                <p className="flex-1 truncate font-semibold text-cream">
                  {req.sender?.username ?? "Unknown player"}
                </p>
                <Button
                  size="sm"
                  loading={busyId === req.id}
                  onClick={() => void acceptRequest(req)}
                >
                  Accept
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busyId === req.id}
                  onClick={() => void rejectRequest(req)}
                >
                  Reject
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Outgoing requests */}
      <Card className="mb-6">
        <h2 className="mb-3 font-display text-lg font-bold text-cream">Sent requests</h2>
        {outgoing.length === 0 ? (
          <p className="text-sm text-muted">No outgoing requests waiting.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {outgoing.map((req) => (
              <li
                key={req.id}
                className="flex items-center gap-3 rounded-lg border border-white/10 bg-charcoal px-3 py-2"
              >
                <Avatar
                  src={req.receiver?.avatar_url}
                  emoji={req.receiver?.avatar_emoji}
                  name={req.receiver?.username}
                />
                <p className="flex-1 truncate font-semibold text-cream">
                  {req.receiver?.username ?? "Unknown player"}
                </p>
                <Badge variant="muted">Pending</Badge>
                <Button
                  size="sm"
                  variant="ghost"
                  loading={busyId === req.id}
                  onClick={() => void cancelRequest(req)}
                >
                  Cancel
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Friends list */}
      <Card>
        <h2 className="mb-3 font-display text-lg font-bold text-cream">
          Your friends ({friends.length})
        </h2>
        {friends.length === 0 ? (
          <p className="text-sm text-muted">
            No friends yet. Search for players above to send a request.
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {friends.map((f) => (
              <FriendCard
                key={f.id}
                profile={f}
                online={isOnline(f.last_seen_at)}
                onMessage={() => void messageFriend(f)}
                onRemove={() => setRemoveTarget(f)}
              />
            ))}
          </div>
        )}
      </Card>

      <Modal
        open={removeTarget !== null}
        onClose={() => setRemoveTarget(null)}
        title="Remove friend?"
      >
        <p className="text-sm text-cream/80">
          Remove {removeTarget?.username} from your friends? You will no longer
          be able to message each other from the friends list.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setRemoveTarget(null)}>
            Keep friend
          </Button>
          <Button
            variant="danger"
            loading={removeTarget !== null && busyId === removeTarget.id}
            onClick={() => removeTarget && void removeFriend(removeTarget)}
          >
            Remove
          </Button>
        </div>
      </Modal>
    </main>
  );
}
