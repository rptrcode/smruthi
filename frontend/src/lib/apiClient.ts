/** Offline-first typed API client with persistent localStorage Bearer auth, IndexedDB cache, and FIFO sync outbox. */

import {
  applyOptimisticCacheUpdate,
  generateClientId,
  readApiCache,
  searchOfflineCache,
  writeApiCache,
  type OutboxUploadField,
} from "./offlineDb";
import { enqueueOutboxItem } from "./syncEngine";

const TOKEN_KEY = "smruthi_owner_token";
let onUnauthorizedHandler: (() => void) | null = null;

export function setOnUnauthorized(handler: (() => void) | null): void {
  onUnauthorizedHandler = handler;
}

export function getToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

export function setToken(token: string): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function authHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const headers: Record<string, string> = { ...extra };
  const token = getToken();
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  return headers;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function isOnlineOnlyPath(path: string): boolean {
  return (
    path.startsWith("/api/auth/") ||
    path.startsWith("/api/journal/cities") ||
    path.startsWith("/api/system/") ||
    path === "/api/health"
  );
}

function isNetworkFailure(err: unknown): boolean {
  return err instanceof TypeError || (err instanceof ApiError && err.status >= 502 && err.status <= 504);
}

function injectClientIdIfNeeded(path: string, body: unknown): unknown {
  if (!body || typeof body !== "object" || Array.isArray(body)) return body;
  const obj = { ...(body as Record<string, unknown>) };
  if (obj.id) return obj;

  if (path === "/api/journal/entries") obj.id = generateClientId("entry");
  else if (path === "/api/records") obj.id = generateClientId("rec");
  else if (path === "/api/books") obj.id = generateClientId("book");
  else if (/^\/api\/books\/[^/]+\/notes$/.test(path)) obj.id = generateClientId("bnote");
  else if (path === "/api/task-projects" || path === "/api/task-projects/outline") obj.id = generateClientId("proj");
  else if (path === "/api/tasks") obj.id = generateClientId("task");
  else if (/^\/api\/tasks\/[^/]+\/subtasks$/.test(path)) obj.id = generateClientId("sub");
  else if (path === "/api/habits") obj.id = generateClientId("hab");

  return obj;
}

async function handleResponse<T>(resp: Response): Promise<T> {
  if (resp.status === 401 && onUnauthorizedHandler) {
    setToken("");
    onUnauthorizedHandler();
  }
  if (!resp.ok) {
    let detail = `HTTP ${resp.status}`;
    try {
      const body = await resp.json();
      if (body && body.detail) {
        detail = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail);
      }
    } catch {
      // ignore JSON parse failure
    }
    throw new ApiError(detail, resp.status);
  }
  if (resp.status === 204) {
    return undefined as T;
  }
  return resp.json() as Promise<T>;
}

export async function apiGet<T>(path: string): Promise<T> {
  try {
    const resp = await fetch(path, { headers: authHeaders({ Accept: "application/json" }) });
    const data = await handleResponse<T>(resp);
    if (!isOnlineOnlyPath(path) && !path.startsWith("/api/search")) {
      await writeApiCache(path, data).catch(() => {});
    }
    return data;
  } catch (err) {
    if (isOnlineOnlyPath(path) || !isNetworkFailure(err)) {
      throw err;
    }
    if (path.startsWith("/api/search")) {
      const url = new URL(path, "http://localhost");
      const q = url.searchParams.get("q") || "";
      const limit = Number(url.searchParams.get("limit") || 8);
      return (await searchOfflineCache(q, limit)) as unknown as T;
    }
    const cached = await readApiCache<T>(path);
    if (cached !== undefined) {
      return cached;
    }
    throw err;
  }
}

export async function apiPost<T>(path: string, body: unknown = {}): Promise<T> {
  const preparedBody = injectClientIdIfNeeded(path, body);
  try {
    const resp = await fetch(path, {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json", Accept: "application/json" }),
      body: JSON.stringify(preparedBody),
    });
    return await handleResponse<T>(resp);
  } catch (err) {
    if (isOnlineOnlyPath(path) || !isNetworkFailure(err)) {
      throw err;
    }
    await enqueueOutboxItem({
      id: generateClientId("outbox"),
      kind: "json",
      method: "POST",
      path,
      body: preparedBody,
      createdAt: Date.now(),
      attempts: 0,
      lastError: null,
    });
    await applyOptimisticCacheUpdate("POST", path, preparedBody);
    return preparedBody as T;
  }
}

export async function apiPut<T>(path: string, body: unknown = {}): Promise<T> {
  try {
    const resp = await fetch(path, {
      method: "PUT",
      headers: authHeaders({ "Content-Type": "application/json", Accept: "application/json" }),
      body: JSON.stringify(body),
    });
    return await handleResponse<T>(resp);
  } catch (err) {
    if (isOnlineOnlyPath(path) || !isNetworkFailure(err)) {
      throw err;
    }
    await enqueueOutboxItem({
      id: generateClientId("outbox"),
      kind: "json",
      method: "PUT",
      path,
      body,
      createdAt: Date.now(),
      attempts: 0,
      lastError: null,
    });
    await applyOptimisticCacheUpdate("PUT", path, body);
    return body as T;
  }
}

export async function apiDelete<T = void>(path: string): Promise<T> {
  try {
    const resp = await fetch(path, { method: "DELETE", headers: authHeaders() });
    return await handleResponse<T>(resp);
  } catch (err) {
    if (isOnlineOnlyPath(path) || !isNetworkFailure(err)) {
      throw err;
    }
    await enqueueOutboxItem({
      id: generateClientId("outbox"),
      kind: "json",
      method: "DELETE",
      path,
      createdAt: Date.now(),
      attempts: 0,
      lastError: null,
    });
    await applyOptimisticCacheUpdate("DELETE", path, null);
    return undefined as T;
  }
}

export async function apiUpload<T>(path: string, formData: FormData): Promise<T> {
  if (!formData.has("client_ref")) {
    formData.append("client_ref", generateClientId("media"));
  }
  try {
    const resp = await fetch(path, {
      method: "POST",
      headers: authHeaders({ Accept: "application/json" }),
      body: formData,
    });
    return await handleResponse<T>(resp);
  } catch (err) {
    if (isOnlineOnlyPath(path) || !isNetworkFailure(err)) {
      throw err;
    }
    const uploadFields: OutboxUploadField[] = [];
    let fileBlob: Blob | undefined;
    let fileName = "upload.bin";
    let fileFieldName = "file";
    let fileType = "application/octet-stream";

    formData.forEach((value, key) => {
      if (value instanceof Blob) {
        fileBlob = value;
        fileFieldName = key;
        fileName = value instanceof File ? value.name : "upload.bin";
        fileType = value.type || fileType;
      } else {
        uploadFields.push({ name: key, value: String(value) });
      }
    });

    await enqueueOutboxItem({
      id: generateClientId("upload"),
      kind: "upload",
      method: "POST",
      path,
      uploadFields,
      fileFieldName,
      fileName,
      fileType,
      fileBlob,
      createdAt: Date.now(),
      attempts: 0,
      lastError: null,
    });

    return {
      id: formData.get("client_ref") || generateClientId("pending"),
      queued_offline: true,
    } as unknown as T;
  }
}

export async function apiFetchBlobUrl(path: string): Promise<string | null> {
  try {
    const resp = await fetch(path, { headers: authHeaders() });
    if (!resp.ok) return null;
    const blob = await resp.blob();
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}
