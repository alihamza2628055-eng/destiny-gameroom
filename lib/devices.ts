import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./types";

const DEVICE_ID_KEY = "dg_device_id";

function randomId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  // Fallback for environments without crypto.randomUUID().
  return `dg-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 10)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Stable per-browser device id, persisted in localStorage.
 * Returns "" during server rendering (no localStorage available).
 */
export function getOrCreateDeviceId(): string {
  if (typeof window === "undefined") return "";
  try {
    let id = window.localStorage.getItem(DEVICE_ID_KEY);
    if (!id) {
      id = randomId();
      window.localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  } catch {
    return randomId();
  }
}

/** Human-readable device name parsed from navigator.userAgent. */
export function getDeviceName(): string {
  if (typeof navigator === "undefined") return "Unknown device";
  const ua = navigator.userAgent;

  let browser = "Browser";
  if (/Edg\//.test(ua)) browser = "Edge";
  else if (/OPR\//.test(ua) || /Opera/.test(ua)) browser = "Opera";
  else if (/Chrome\//.test(ua) && !/Chromium/.test(ua)) browser = "Chrome";
  else if (/Firefox\//.test(ua)) browser = "Firefox";
  else if (/Safari\//.test(ua) && !/Chrome\//.test(ua)) browser = "Safari";

  let os = "Unknown OS";
  if (/iPhone/.test(ua)) os = "iPhone";
  else if (/iPad/.test(ua)) os = "iPad";
  else if (/Android/.test(ua)) os = "Android";
  else if (/Windows/.test(ua)) os = "Windows";
  else if (/Mac OS X/.test(ua)) os = "macOS";
  else if (/Linux/.test(ua)) os = "Linux";
  else if (/CrOS/.test(ua)) os = "ChromeOS";

  return `${browser} on ${os}`;
}

export type RegisterDeviceResult =
  | { ok: true; duplicate: boolean }
  | { ok: false; error: string };

/**
 * Registers the current browser as a device for the given user.
 * Returns { duplicate: true } when this device was previously used by
 * another account (an admin has been notified server-side).
 * Never throws; failures are returned so callers can ignore them silently.
 */
export async function registerCurrentDevice(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<RegisterDeviceResult> {
  void supabase;
  void userId;
  try {
    const deviceId = getOrCreateDeviceId();
    if (!deviceId) return { ok: false, error: "No device id available." };
    const res = await fetch("/api/devices/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        device_id: deviceId,
        device_name: getDeviceName(),
        platform: typeof navigator !== "undefined" ? navigator.platform : null,
      }),
    });
    const data = (await res.json()) as { duplicate?: boolean; error?: string };
    if (!res.ok) {
      return { ok: false, error: data.error ?? "Device registration failed." };
    }
    return { ok: true, duplicate: Boolean(data.duplicate) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Device registration failed.",
    };
  }
}
