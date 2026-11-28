import { NextResponse, type NextRequest } from "next/server";
import { createServiceSupabase } from "@/lib/supabase-server";

const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,20}$/;

/** Light in-memory per-IP rate limit: max 30 checks per minute. */
const hits = new Map<string, number[]>();
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 30;

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_PER_WINDOW) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(now);
  hits.set(ip, recent);
  return false;
}

function clientIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "unknown"
  );
}

export async function GET(req: NextRequest) {
  if (rateLimited(clientIp(req))) {
    return NextResponse.json(
      { available: false, error: "Too many requests. Try again in a minute." },
      { status: 429 },
    );
  }

  const username = req.nextUrl.searchParams.get("username")?.trim() ?? "";
  if (!USERNAME_PATTERN.test(username)) {
    return NextResponse.json(
      {
        available: false,
        error:
          "Username must be 3-20 characters, letters, numbers and underscores only.",
      },
      { status: 400 },
    );
  }

  const service = createServiceSupabase();
  if (!service) {
    return NextResponse.json(
      { available: false, error: "Supabase is not configured." },
      { status: 503 },
    );
  }

  const { data, error } = await service
    .from("profiles")
    .select("id")
    .ilike("username", username)
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      { available: false, error: "Could not check username availability." },
      { status: 500 },
    );
  }

  return NextResponse.json({ available: !data });
}
