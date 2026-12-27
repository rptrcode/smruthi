import { apiGet, apiPost } from "./apiClient";

export interface PushConfigResponse {
  enabled: boolean;
  vapid_public_key?: string | null;
  subscription_count: number;
}

export interface PushActionResponse {
  status: string;
  sent: number;
  detail: string;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replaceAll("-", "+").replaceAll("_", "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isPushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

export async function getPushConfig(): Promise<PushConfigResponse> {
  return apiGet<PushConfigResponse>("/api/push/config");
}

export async function getCurrentBrowserSubscription(): Promise<PushSubscription | null> {
  if (!isPushSupported()) return null;
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}

export async function subscribeBrowserPush(vapidPublicKey: string): Promise<void> {
  if (!isPushSupported()) {
    throw new Error("Web Push is not supported in this browser.");
  }
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error("Notification permission was not granted.");
  }
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
    });
  }
  const json = sub.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
    throw new Error("Browser returned an incomplete push subscription.");
  }
  await apiPost<PushActionResponse>("/api/push/subscribe", {
    endpoint: json.endpoint,
    keys: {
      p256dh: json.keys.p256dh,
      auth: json.keys.auth,
    },
    user_agent: navigator.userAgent.slice(0, 300),
  });
}

export async function unsubscribeBrowserPush(): Promise<void> {
  const sub = await getCurrentBrowserSubscription();
  if (!sub) return;
  const endpoint = sub.endpoint;
  await sub.unsubscribe();
  await apiPost<PushActionResponse>("/api/push/unsubscribe", { endpoint });
}

export async function sendTestPush(): Promise<PushActionResponse> {
  return apiPost<PushActionResponse>("/api/push/test", {});
}
