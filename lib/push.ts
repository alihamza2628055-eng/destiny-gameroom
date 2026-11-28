/**
 * Client-side Web Push helpers (browser only — no server imports).
 *
 * VAPID PUBLIC KEY NOTE:
 * The public key must be exposed to the browser, so it is read from
 * `NEXT_PUBLIC_VAPID_PUBLIC_KEY`. The operator must set
 * NEXT_PUBLIC_VAPID_PUBLIC_KEY in the Vercel env vars (public by design).
 * Only the PRIVATE key (VAPID_PRIVATE_KEY) stays server-side — it is never
 * imported or referenced here. The `.env.example` entry is still named
 * VAPID_PUBLIC_KEY; the docs/foundation owner needs to rename it to
 * NEXT_PUBLIC_VAPID_PUBLIC_KEY there (this file intentionally does not edit
 * .env.example, which is owned by another phase).
 */

/** "use client" safe: this module only touches browser APIs. */

export type PushPermissionState = "granted" | "denied" | "default" | "unsupported";

/**
 * The VAPID public key the browser needs to create a push subscription.
 * Returns null when it is not configured.
 */
export function getVapidPublicKey(): string | null {
  const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  return key && key.trim().length > 0 ? key.trim() : null;
}

export function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const base64Safe = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64Safe);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function isPushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

/** Stable per-browser device id, so a subscription can be told apart. */
function getDeviceId(): string {
  const KEY = "dg-push-device-id";
  try {
    let id = window.localStorage.getItem(KEY);
    if (!id) {
      id =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `dg-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      window.localStorage.setItem(KEY, id);
    }
    return id;
  } catch {
    return `dg-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
}

/**
 * Subscribe this browser for push notifications.
 * MUST only be called from a user gesture (e.g. the settings toggle):
 * it requests Notification permission.
 */
export async function subscribeUser(): Promise<{
  ok: boolean;
  message: string;
}> {
  if (!isPushSupported()) {
    return { ok: false, message: "Push notifications are not supported in this browser." };
  }

  const vapidKey = getVapidPublicKey();
  if (!vapidKey) {
    return {
      ok: false,
      message:
        "Push not configured — set VAPID keys (NEXT_PUBLIC_VAPID_PUBLIC_KEY is missing).",
    };
  }

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    return { ok: false, message: "Notification permission was not granted." };
  }

  try {
    const registration = await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;

    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey) as BufferSource,
      });
    }

    const json = subscription.toJSON();
    const p256dh = json.keys?.p256dh;
    const auth = json.keys?.auth;
    if (!subscription.endpoint || !p256dh || !auth) {
      return { ok: false, message: "Could not create a push subscription." };
    }

    const res = await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        endpoint: subscription.endpoint,
        keys: { p256dh, auth },
        device_id: getDeviceId(),
      }),
    });
    const data = (await res.json().catch(() => null)) as {
      error?: string;
    } | null;
    if (!res.ok) {
      // Roll back the browser-side subscription so state stays consistent.
      await subscription.unsubscribe().catch(() => undefined);
      return {
        ok: false,
        message: data?.error ?? "Could not save the push subscription.",
      };
    }

    return { ok: true, message: "Push notifications enabled on this device." };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error ? err.message : "Could not enable push notifications.",
    };
  }
}

/** Remove this browser's push subscription, locally and server-side. */
export async function unsubscribeUser(): Promise<boolean> {
  if (!isPushSupported()) return false;
  try {
    const registration = await navigator.serviceWorker.getRegistration("/sw.js");
    const subscription =
      (await registration?.pushManager.getSubscription()) ?? null;
    if (!subscription) return true;

    const endpoint = subscription.endpoint;
    const unsubscribed = await subscription.unsubscribe();
    if (!unsubscribed) return false;

    const res = await fetch("/api/push/subscribe", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** Current push permission state for this browser. */
export async function getSubscriptionState(): Promise<PushPermissionState> {
  if (!isPushSupported()) return "unsupported";
  return Notification.permission as PushPermissionState;
}

/** True when this browser already has an active push subscription. */
export async function hasActiveSubscription(): Promise<boolean> {
  if (!isPushSupported()) return false;
  try {
    const registration = await navigator.serviceWorker.getRegistration("/sw.js");
    const subscription =
      (await registration?.pushManager.getSubscription()) ?? null;
    return Boolean(subscription);
  } catch {
    return false;
  }
}
