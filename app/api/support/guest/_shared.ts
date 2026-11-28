import { NextResponse } from "next/server";

/**
 * Shared helpers for the guest-support API routes.
 *
 * NOTE (sender workaround): messages.sender_id is NOT NULL and references
 * profiles, so a guest has no id of their own to send as. Guest messages
 * are therefore stored with sender_id = the oldest admin's profile id and
 * the body prefixed "[Guest: name <email>] " (first message) or "[Guest] "
 * (follow-ups). Admins must read the prefix to tell guest text apart from
 * their own replies. If no admin profile exists yet, guest support returns
 * 503 until an admin is created.
 */

/** In-memory per-IP rate limiting (per process; resets on restart). */
const hits = new Map<string, number[]>();

export function rateLimited(ip: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const list = (hits.get(ip) ?? []).filter((t) => now - t < windowMs);
  if (list.length >= max) {
    hits.set(ip, list);
    return true;
  }
  list.push(now);
  hits.set(ip, list);
  return false;
}

export function clientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return req.headers.get("x-real-ip") ?? "unknown";
}

export function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export const EMAIL_RE =
  /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
