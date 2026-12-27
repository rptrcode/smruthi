import { useEffect, useState } from "react";
import { getToken } from "./apiClient";
import { clearApiCache, offlineDb, type SyncOutboxItem } from "./offlineDb";

export interface SyncStatusState {
  isOnline: boolean;
  pendingCount: number;
  isSyncing: boolean;
  lastSyncedAt: number | null;
  lastError: string | null;
}

type SyncListener = (state: SyncStatusState) => void;

const listeners = new Set<SyncListener>();
let flushing = false;
let state: SyncStatusState = {
  isOnline: typeof navigator !== "undefined" ? navigator.onLine !== false : true,
  pendingCount: 0,
  isSyncing: false,
  lastSyncedAt: null,
  lastError: null,
};

function emit(patch: Partial<SyncStatusState>) {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn(state));
}

export async function refreshPendingCount(): Promise<number> {
  const count = await offlineDb.syncOutbox.count();
  emit({ pendingCount: count });
  return count;
}

export async function enqueueOutboxItem(item: Omit<SyncOutboxItem, "seq">): Promise<void> {
  await offlineDb.syncOutbox.add(item);
  await refreshPendingCount();
}

function buildAuthHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const headers: Record<string, string> = { ...extra };
  const token = getToken();
  if (token) headers["Authorization"] = `Bearer ${token}`;
  return headers;
}

/** Drain FIFO sync_outbox sequentially against FastAPI. */
export async function flushOutbox(): Promise<{ synced: number; remaining: number }> {
  if (flushing) {
    return { synced: 0, remaining: await offlineDb.syncOutbox.count() };
  }
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    emit({ isOnline: false });
    return { synced: 0, remaining: await offlineDb.syncOutbox.count() };
  }

  const items = await offlineDb.syncOutbox.orderBy("seq").toArray();
  if (items.length === 0) {
    emit({ pendingCount: 0, isSyncing: false });
    return { synced: 0, remaining: 0 };
  }

  flushing = true;
  emit({ isSyncing: true, lastError: null });
  let synced = 0;

  try {
    for (const item of items) {
      let resp: Response;
      try {
        if (item.kind === "upload") {
          const fd = new FormData();
          for (const f of item.uploadFields || []) {
            fd.append(f.name, f.value);
          }
          if (item.fileBlob) {
            fd.append(item.fileFieldName || "file", item.fileBlob, item.fileName || "upload.bin");
          }
          resp = await fetch(item.path, {
            method: "POST",
            headers: buildAuthHeaders({ Accept: "application/json" }),
            body: fd,
          });
        } else {
          resp = await fetch(item.path, {
            method: item.method,
            headers: buildAuthHeaders({
              "Content-Type": "application/json",
              Accept: "application/json",
            }),
            body: item.method === "DELETE" ? undefined : JSON.stringify(item.body ?? {}),
          });
        }
      } catch (err) {
        // Still offline or server unreachable — keep in queue and stop draining
        const msg = err instanceof Error ? err.message : "Network unavailable";
        if (item.seq !== undefined) {
          await offlineDb.syncOutbox.update(item.seq, {
            attempts: item.attempts + 1,
            lastError: msg,
          });
        }
        emit({ isOnline: false, lastError: msg });
        break;
      }

      if (resp.ok || resp.status === 404 || resp.status === 409) {
        if (item.seq !== undefined) {
          await offlineDb.syncOutbox.delete(item.seq);
        }
        synced += 1;
      } else if (resp.status === 401 || resp.status >= 500) {
        const msg = `HTTP ${resp.status}`;
        if (item.seq !== undefined) {
          await offlineDb.syncOutbox.update(item.seq, {
            attempts: item.attempts + 1,
            lastError: msg,
          });
        }
        emit({ lastError: msg });
        break;
      } else {
        // Permanent 4xx validation error — drop to avoid head-of-line blocking
        if (item.seq !== undefined) {
          await offlineDb.syncOutbox.delete(item.seq);
        }
        emit({ lastError: `Dropped invalid queued request (HTTP ${resp.status})` });
      }
    }

    const remaining = await offlineDb.syncOutbox.count();
    emit({
      isOnline: true,
      pendingCount: remaining,
      isSyncing: false,
      lastSyncedAt: synced > 0 ? Date.now() : state.lastSyncedAt,
    });
    return { synced, remaining };
  } finally {
    flushing = false;
    emit({ isSyncing: false });
  }
}

export async function clearOfflineCacheAndRefresh(): Promise<void> {
  await clearApiCache();
}

let listenersAttached = false;

export function startAutoSync(onSynced?: (count: number) => void): void {
  if (listenersAttached || typeof window === "undefined") return;
  listenersAttached = true;

  void refreshPendingCount();

  const tryFlush = async () => {
    emit({ isOnline: navigator.onLine });
    if (navigator.onLine) {
      const res = await flushOutbox();
      if (res.synced > 0 && onSynced) onSynced(res.synced);
    }
  };

  window.addEventListener("online", () => void tryFlush());
  window.addEventListener("offline", () => emit({ isOnline: false }));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      void tryFlush();
    }
  });
}

export function useSyncStatus(): SyncStatusState {
  const [snap, setSnap] = useState<SyncStatusState>(state);

  useEffect(() => {
    listeners.add(setSnap);
    void refreshPendingCount();
    return () => {
      listeners.delete(setSnap);
    };
  }, []);

  return snap;
}
