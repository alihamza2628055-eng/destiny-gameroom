import { NextRequest, NextResponse } from "next/server";
import {
  createServerSupabase,
  createServiceSupabase,
} from "@/lib/supabase-server";

/**
 * POST /api/push/subscribe
 *   Request:  { endpoint: string, keys: { p256dh: string, auth: string }, device_id?: string }
 *   Response: 200 { ok: true } | 400 { error } | 401 { error } | 500 { error }
 * DELETE /api/push/subscribe
 *   Request:  { endpoint: string }
 *   Response: 200 { ok: true } | 400 { error } | 401 { error } | 500 { error }
 */

async function getAuthedUserId() {
  const supabase = await createServerSupabase();
  if (!supabase) return null;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

function isValidSubscriptionBody(body: unknown): body is {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  device_id?: string;
} {
  if (typeof body !== "object" || body === null) return false;
  const b = body as Record<string, unknown>;
  if (typeof b.endpoint !== "string" || b.endpoint.length === 0) return false;
  if (typeof b.keys !== "object" || b.keys === null) return false;
  const keys = b.keys as Record<string, unknown>;
  return (
    typeof keys.p256dh === "string" &&
    keys.p256dh.length > 0 &&
    typeof keys.auth === "string" &&
    keys.auth.length > 0
  );
}

export async function POST(req: NextRequest) {
  const userId = await getAuthedUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body: unknown = await req.json().catch(() => null);
  if (!isValidSubscriptionBody(body)) {
    return NextResponse.json(
      { error: "Invalid subscription: endpoint and keys.p256dh/auth are required." },
      { status: 400 },
    );
  }

  const service = createServiceSupabase();
  if (!service) {
    return NextResponse.json(
      { error: "Server misconfigured — Supabase service key is missing." },
      { status: 500 },
    );
  }

  const { error } = await service.from("push_subscriptions").upsert(
    {
      user_id: userId,
      endpoint: body.endpoint,
      p256dh: body.keys.p256dh,
      auth: body.keys.auth,
      device_id:
        typeof body.device_id === "string" && body.device_id.length > 0
          ? body.device_id
          : null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "endpoint" },
  );

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const userId = await getAuthedUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body: unknown = await req.json().catch(() => null);
  const endpoint =
    typeof body === "object" && body !== null
      ? (body as Record<string, unknown>).endpoint
      : undefined;
  if (typeof endpoint !== "string" || endpoint.length === 0) {
    return NextResponse.json({ error: "endpoint is required." }, { status: 400 });
  }

  const service = createServiceSupabase();
  if (!service) {
    return NextResponse.json(
      { error: "Server misconfigured — Supabase service key is missing." },
      { status: 500 },
    );
  }

  const { error } = await service
    .from("push_subscriptions")
    .delete()
    .eq("user_id", userId)
    .eq("endpoint", endpoint);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
