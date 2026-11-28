import { NextRequest, NextResponse } from "next/server";
import * as webpush from "web-push";
import {
  createServerSupabase,
  createServiceSupabase,
  isAdmin,
} from "@/lib/supabase-server";
import type { Database } from "@/lib/types";

/**
 * POST /api/push/send — admin only.
 *   Request:  { title: string, body: string, image_url?: string,
 *               target_audience: "all" | "online" | "admins" | "custom",
 *               target_user_ids?: string[] }
 *   Response: 200 { sent: number, failed: number, total: number }
 *             400 { error } | 401 { error } | 403 { error }
 *             500 { error: "Push not configured — set VAPID keys" }
 *                 (when VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY / VAPID_SUBJECT
 *                  are missing; the private key is never logged.)
 * Recipients are capped at 1000 per send. Expired subscriptions
 * (push endpoint answers 410 or 404) are deleted.
 */

const MAX_RECIPIENTS = 1000;
const ONLINE_WINDOW_MS = 5 * 60 * 1000;

const AUDIENCES = ["all", "online", "admins", "custom"] as const;
type Audience = (typeof AUDIENCES)[number];

type PushSubscriptionRow = Pick<
  Database["public"]["Tables"]["push_subscriptions"]["Row"],
  "endpoint" | "p256dh" | "auth"
>;

function getWebPushErrorStatus(err: unknown): number | null {
  if (typeof err === "object" && err !== null && "statusCode" in err) {
    const code = (err as { statusCode?: unknown }).statusCode;
    return typeof code === "number" ? code : null;
  }
  return null;
}

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabase();
  if (!supabase) {
    return NextResponse.json(
      { error: "Server misconfigured — Supabase is not configured." },
      { status: 500 },
    );
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!(await isAdmin(user.id))) {
    return NextResponse.json({ error: "Forbidden — admin only." }, { status: 403 });
  }

  const body: unknown = await req.json().catch(() => null);
  if (typeof body !== "object" || body === null) {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const b = body as Record<string, unknown>;

  const title = typeof b.title === "string" ? b.title.trim() : "";
  const messageBody = typeof b.body === "string" ? b.body.trim() : "";
  const imageUrl =
    typeof b.image_url === "string" && b.image_url.trim().length > 0
      ? b.image_url.trim()
      : null;
  const targetAudience = b.target_audience;
  if (!title || !messageBody) {
    return NextResponse.json(
      { error: "title and body are required." },
      { status: 400 },
    );
  }
  if (
    typeof targetAudience !== "string" ||
    !(AUDIENCES as readonly string[]).includes(targetAudience)
  ) {
    return NextResponse.json(
      { error: "target_audience must be one of: all, online, admins, custom." },
      { status: 400 },
    );
  }
  const audience = targetAudience as Audience;

  let targetUserIds: string[] | null = null;
  if (audience === "custom") {
    if (
      !Array.isArray(b.target_user_ids) ||
      b.target_user_ids.length === 0 ||
      !b.target_user_ids.every((id) => typeof id === "string" && id.length > 0)
    ) {
      return NextResponse.json(
        { error: "target_user_ids (non-empty string array) is required for custom audience." },
        { status: 400 },
      );
    }
    targetUserIds = [...new Set(b.target_user_ids as string[])];
  }

  // VAPID must be configured before any delivery is attempted.
  // The private key is only read here, server-side, and never logged.
  const vapidPublicKey = process.env.VAPID_PUBLIC_KEY;
  const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY;
  const vapidSubject = process.env.VAPID_SUBJECT;
  if (!vapidPublicKey || !vapidPrivateKey || !vapidSubject) {
    return NextResponse.json(
      { error: "Push not configured — set VAPID keys" },
      { status: 500 },
    );
  }

  const service = createServiceSupabase();
  if (!service) {
    return NextResponse.json(
      { error: "Server misconfigured — Supabase service key is missing." },
      { status: 500 },
    );
  }

  // Resolve recipient user ids for the audience, then their subscriptions.
  let recipientUserIds: string[] | null = null; // null = every subscription
  if (audience === "online") {
    const since = new Date(Date.now() - ONLINE_WINDOW_MS).toISOString();
    const { data, error } = await service
      .from("profiles")
      .select("id")
      .gte("last_seen_at", since);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    recipientUserIds = (data ?? []).map((row) => row.id);
  } else if (audience === "admins") {
    const [{ data: profiles, error: profileError }, { data: adminRows, error: adminError }] =
      await Promise.all([
        service
          .from("profiles")
          .select("id")
          .in("role", ["admin", "super_admin"]),
        service.from("admin_users").select("user_id"),
      ]);
    if (profileError) {
      return NextResponse.json({ error: profileError.message }, { status: 500 });
    }
    if (adminError) {
      return NextResponse.json({ error: adminError.message }, { status: 500 });
    }
    recipientUserIds = [
      ...new Set([
        ...(profiles ?? []).map((row) => row.id),
        ...(adminRows ?? []).map((row) => row.user_id),
      ]),
    ];
  } else if (audience === "custom") {
    recipientUserIds = targetUserIds;
  }

  let subsQuery = service
    .from("push_subscriptions")
    .select("endpoint, p256dh, auth")
    .limit(MAX_RECIPIENTS);
  if (recipientUserIds !== null) {
    if (recipientUserIds.length === 0) {
      // No recipients in this audience: record the notification with 0 deliveries.
      const { error: insertError } = await service.from("notifications").insert({
        title,
        body: messageBody,
        image_url: imageUrl,
        target_audience: audience,
        target_user_ids: targetUserIds,
        sent_by: user.id,
        sent_at: new Date().toISOString(),
        delivery_count: 0,
      });
      if (insertError) {
        return NextResponse.json({ error: insertError.message }, { status: 500 });
      }
      return NextResponse.json({ sent: 0, failed: 0, total: 0 });
    }
    subsQuery = subsQuery.in("user_id", recipientUserIds);
  }
  const { data: subscriptions, error: subsError } = await subsQuery;
  if (subsError) {
    return NextResponse.json({ error: subsError.message }, { status: 500 });
  }
  const subs = (subscriptions ?? []) as PushSubscriptionRow[];
  const total = subs.length;

  webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);
  const payload = JSON.stringify({
    title,
    body: messageBody,
    url: "/notifications",
    ...(imageUrl ? { image: imageUrl } : {}),
  });

  const results = await Promise.allSettled(
    subs.map((sub) =>
      webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: { p256dh: sub.p256dh, auth: sub.auth },
        },
        payload,
      ),
    ),
  );

  let sent = 0;
  const expiredEndpoints: string[] = [];
  results.forEach((result, i) => {
    if (result.status === "fulfilled") {
      sent += 1;
    } else {
      const status = getWebPushErrorStatus(result.reason);
      if (status === 410 || status === 404) {
        expiredEndpoints.push(subs[i].endpoint);
      }
    }
  });
  const failed = total - sent;

  if (expiredEndpoints.length > 0) {
    await service
      .from("push_subscriptions")
      .delete()
      .in("endpoint", expiredEndpoints);
  }

  const { error: insertError } = await service.from("notifications").insert({
    title,
    body: messageBody,
    image_url: imageUrl,
    target_audience: audience,
    target_user_ids: targetUserIds,
    sent_by: user.id,
    sent_at: new Date().toISOString(),
    delivery_count: sent,
  });
  if (insertError) {
    return NextResponse.json({ error: insertError.message }, { status: 500 });
  }

  return NextResponse.json({ sent, failed, total });
}
