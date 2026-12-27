/// <reference lib="webworker" />

import { precacheAndRoute, cleanupOutdatedCaches } from "workbox-precaching";
import { registerRoute } from "workbox-routing";
import { StaleWhileRevalidate } from "workbox-strategies";
import { ExpirationPlugin } from "workbox-expiration";

declare let self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
};

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    void self.skipWaiting();
  }
});

// Cache authenticated/loaded thumbnails for smooth offline browsing
registerRoute(
  ({ url }) => url.pathname.startsWith("/api/media/") && url.pathname.endsWith("/thumbnail"),
  new StaleWhileRevalidate({
    cacheName: "smruthi-thumbnails",
    plugins: [new ExpirationPlugin({ maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 14 })],
  }),
);

// Helper to persist Android Web Share Target payloads in IndexedDB for JournalView pickup
function saveSharedDraftToIdb(draft: {
  title: string;
  text: string;
  url: string;
  files: { name: string; type: string; blob: Blob }[];
}): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("smruthi_share_v1", 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("drafts")) {
        db.createObjectStore("drafts");
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction("drafts", "readwrite");
      tx.objectStore("drafts").put(draft, "latest");
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    };
    req.onerror = () => reject(req.error);
  });
}

// Intercept Android Share Sheet POST /share-target
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method === "POST" && url.pathname === "/share-target") {
    event.respondWith(
      (async () => {
        try {
          const formData = await event.request.formData();
          const title = String(formData.get("title") || "");
          const text = String(formData.get("text") || "");
          const sharedUrl = String(formData.get("url") || "");
          const rawFiles = formData.getAll("media");
          const files: { name: string; type: string; blob: Blob }[] = [];
          for (const item of rawFiles) {
            if (item instanceof File && item.size > 0) {
              files.push({ name: item.name, type: item.type || "image/jpeg", blob: item });
            }
          }
          await saveSharedDraftToIdb({ title, text, url: sharedUrl, files });
        } catch {
          // ignore malformed share payloads and still redirect to journal
        }
        return Response.redirect("/?tab=journal&shared=1", 303);
      })(),
    );
  }
});

// Web Push notification handler
self.addEventListener("push", (event) => {
  let payload: {
    title?: string;
    body?: string;
    url?: string;
    task_id?: string;
    actions?: { action: string; title: string }[];
  } = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { title: "Smruthi", body: event.data?.text() || "New reminder" };
  }

  const options: NotificationOptions & { actions?: { action: string; title: string }[] } = {
    body: payload.body || "",
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    data: {
      url: payload.url || "/",
      task_id: payload.task_id || null,
    },
    actions: payload.actions || [],
  };

  event.waitUntil(self.registration.showNotification(payload.title || "Smruthi", options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = (event.notification.data || {}) as { url?: string; task_id?: string | null };
  const action = event.action;

  if ((action === "snooze_1h" || action === "snooze_tomorrow") && data.task_id) {
    const mode = action === "snooze_tomorrow" ? "tomorrow" : "1h";
    event.waitUntil(
      fetch("/api/push/snooze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ task_id: data.task_id, mode }),
      }).catch(() => {}),
    );
    return;
  }

  const targetUrl = data.url || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client) {
          void client.navigate(targetUrl);
          return client.focus();
        }
      }
      return self.clients.openWindow(targetUrl);
    }),
  );
});
