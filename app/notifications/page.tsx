"use client";

import { useCallback, useEffect, useState } from "react";
import { Bell, BellOff } from "lucide-react";
import { getBrowserSupabase, isSupabaseConfigured } from "@/lib/supabase";
import {
  getSubscriptionState,
  getVapidPublicKey,
  hasActiveSubscription,
  subscribeUser,
  unsubscribeUser,
  type PushPermissionState,
} from "@/lib/push";
import type { Notification } from "@/lib/types";
import { Badge, Button, Card, EmptyState, Spinner, Toggle } from "@/components/ui";

export default function NotificationsPage() {
  const [loading, setLoading] = useState(true);
  const [signedIn, setSignedIn] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [permission, setPermission] = useState<PushPermissionState>("default");
  const [subscribed, setSubscribed] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [message, setMessage] = useState("");
  const [history, setHistory] = useState<Notification[]>([]);

  const vapidConfigured = getVapidPublicKey() !== null;
  const pushSupported =
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window;

  const refreshPushState = useCallback(async () => {
    const [state, active] = await Promise.all([
      getSubscriptionState(),
      hasActiveSubscription(),
    ]);
    setPermission(state);
    setSubscribed(active);
  }, []);

  useEffect(() => {
    async function load() {
      if (!isSupabaseConfigured()) {
        setLoading(false);
        return;
      }
      const supabase = getBrowserSupabase();
      if (!supabase) {
        setLoading(false);
        return;
      }
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setLoading(false);
        return;
      }
      setSignedIn(true);

      const [profileRes, historyRes] = await Promise.all([
        supabase
          .from("profiles")
          .select("role")
          .eq("id", user.id)
          .maybeSingle(),
        supabase
          .from("notifications")
          .select("*")
          .order("sent_at", { ascending: false }),
        refreshPushState(),
      ]);

      const admin =
        profileRes.data?.role === "admin" ||
        profileRes.data?.role === "super_admin";
      setIsAdmin(admin);

      // Row-level security already limits rows to the targeted set; apply the
      // same visibility rule client-side for clarity: 'all' (and 'online',
      // which the schema treats as visible to all authenticated users),
      // rows addressed to this user, and 'admins' rows when the caller is
      // an admin.
      const rows = (historyRes.data ?? []) as Notification[];
      setHistory(
        rows.filter(
          (row) =>
            row.target_audience === "all" ||
            row.target_audience === "online" ||
            (row.target_user_ids ?? []).includes(user.id) ||
            (row.target_audience === "admins" && admin),
        ),
      );
      setLoading(false);
    }
    load();
  }, [refreshPushState]);

  async function handleToggle(next: boolean) {
    setToggling(true);
    setMessage("");
    if (next) {
      const result = await subscribeUser();
      setMessage(result.message);
      if (result.ok) await refreshPushState();
    } else {
      const ok = await unsubscribeUser();
      setMessage(
        ok
          ? "Push notifications disabled on this device."
          : "Could not disable push notifications.",
      );
      if (ok) await refreshPushState();
    }
    setToggling(false);
  }

  if (loading) {
    return (
      <main className="mx-auto flex min-h-screen max-w-2xl items-center justify-center p-4">
        <Spinner size={28} />
      </main>
    );
  }

  if (!isSupabaseConfigured() || !signedIn) {
    return (
      <main className="mx-auto max-w-2xl p-4">
        <Card>
          <EmptyState
            icon={<Bell size={32} />}
            title="Sign in to view notifications"
            text="You need an account to manage push notifications and see notification history."
            action={
              <Button variant="gold" onClick={() => (window.location.href = "/")}>
                Go to sign in
              </Button>
            }
          />
        </Card>
      </main>
    );
  }

  const permissionLabel =
    permission === "granted"
      ? "Granted"
      : permission === "denied"
        ? "Denied"
        : permission === "unsupported"
          ? "Unsupported"
          : "Not asked yet";

  return (
    <main className="mx-auto max-w-2xl space-y-6 p-4">
      <div>
        <h1 className="font-display text-2xl font-bold text-cream">Notifications</h1>
        <p className="text-sm text-muted">
          Manage push notifications on this device and review past announcements.
        </p>
      </div>

      <Card>
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {subscribed ? <Bell size={20} className="text-gold" /> : <BellOff size={20} className="text-muted" />}
            <div>
              <p className="font-semibold text-cream">Push notifications</p>
              <p className="text-xs text-muted">
                Permission: {permissionLabel}
                {subscribed ? " · Subscribed on this device" : " · Not subscribed on this device"}
              </p>
            </div>
          </div>
          <Toggle
            checked={subscribed}
            onChange={handleToggle}
            label="Enable push notifications"
            disabled={toggling || !pushSupported || !vapidConfigured}
          />
        </div>

        {!pushSupported && (
          <p className="mt-3 text-sm text-red-400">
            Push notifications are not supported in this browser.
          </p>
        )}
        {pushSupported && !vapidConfigured && (
          <p className="mt-3 text-sm text-red-400">
            Push not configured — set VAPID keys (NEXT_PUBLIC_VAPID_PUBLIC_KEY is
            missing). Ask an admin to configure push before enabling it.
          </p>
        )}
        {permission === "denied" && (
          <p className="mt-3 text-sm text-muted">
            Notifications are blocked for this site. Re-enable them in your
            browser&apos;s site settings, then turn the toggle on again.
          </p>
        )}
        {message && <p className="mt-3 text-sm text-cream">{message}</p>}
        {toggling && (
          <p className="mt-3 flex items-center gap-2 text-sm text-muted">
            <Spinner size={14} /> Working…
          </p>
        )}
        <p className="mt-4 text-xs text-muted">
          Notifications work when the browser is closed where supported, provided
          permission was granted and the subscription is still valid.
          Messenger-style floating bubbles are not supported on Android PWAs.
        </p>
      </Card>

      <section className="space-y-3">
        <h2 className="font-display text-lg font-bold text-cream">
          Notification history
        </h2>
        {history.length === 0 ? (
          <Card>
            <EmptyState
              icon={<Bell size={32} />}
              title="No notifications yet"
              text="Announcements sent to you will appear here."
            />
          </Card>
        ) : (
          history.map((row) => {
            const sentAt = row.sent_at ?? row.created_at;
            return (
              <Card key={row.id}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-cream">{row.title}</p>
                    <p className="mt-1 text-sm text-muted">{row.body}</p>
                    <p className="mt-2 text-xs text-muted">
                      {new Date(sentAt).toLocaleString()}
                    </p>
                  </div>
                  <Badge variant="muted">{row.target_audience}</Badge>
                </div>
                {row.image_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={row.image_url}
                    alt=""
                    className="mt-3 max-h-48 w-full rounded-lg object-cover"
                  />
                )}
              </Card>
            );
          })
        )}
      </section>
    </main>
  );
}
