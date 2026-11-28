import { NextResponse, type NextRequest } from "next/server";
import { createServerSupabase, createServiceSupabase } from "@/lib/supabase-server";

type RegisterBody = {
  device_id?: unknown;
  device_name?: unknown;
  platform?: unknown;
};

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabase();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase is not configured." },
      { status: 503 },
    );
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  let body: RegisterBody;
  try {
    body = (await req.json()) as RegisterBody;
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const deviceId = typeof body.device_id === "string" ? body.device_id.trim() : "";
  const deviceName =
    typeof body.device_name === "string" ? body.device_name.slice(0, 120) : null;
  const platform =
    typeof body.platform === "string" ? body.platform.slice(0, 120) : null;

  if (!deviceId || deviceId.length > 128) {
    return NextResponse.json(
      { error: "A valid device_id is required." },
      { status: 400 },
    );
  }

  const service = createServiceSupabase();
  if (!service) {
    return NextResponse.json(
      { error: "Supabase is not configured." },
      { status: 503 },
    );
  }

  // Duplicate-account detection: has this device_id been used by another user?
  let duplicate = false;
  const { data: existing } = await service
    .from("devices")
    .select("user_id")
    .eq("device_id", deviceId)
    .neq("user_id", user.id)
    .limit(1);

  if (existing && existing.length > 0) {
    duplicate = true;
    const otherUserId = existing[0].user_id;
    // Flag it for admins as a report (moderation_logs.admin_id must be a
    // real admin uuid, so a report is the correct contract-fitting record).
    // Best effort: a failed report insert must not block device registration.
    await service.from("reports").insert({
      reporter_id: user.id,
      reported_user_id: otherUserId,
      reason: "duplicate_device",
      details: `Device ${deviceId} was previously used by another account.`,
    });
  }

  const { error: upsertError } = await service.from("devices").upsert(
    {
      user_id: user.id,
      device_id: deviceId,
      device_name: deviceName,
      platform,
      last_seen_at: new Date().toISOString(),
    },
    { onConflict: "user_id,device_id" },
  );

  if (upsertError) {
    return NextResponse.json(
      { error: "Could not register this device." },
      { status: 500 },
    );
  }

  return NextResponse.json({ ok: true, duplicate });
}
