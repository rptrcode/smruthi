/** Typed API client with persistent localStorage Bearer session support for PWA. */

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
  const resp = await fetch(path, { headers: authHeaders({ Accept: "application/json" }) });
  return handleResponse<T>(resp);
}

export async function apiPost<T>(path: string, body: unknown = {}): Promise<T> {
  const resp = await fetch(path, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json", Accept: "application/json" }),
    body: JSON.stringify(body),
  });
  return handleResponse<T>(resp);
}

export async function apiPut<T>(path: string, body: unknown = {}): Promise<T> {
  const resp = await fetch(path, {
    method: "PUT",
    headers: authHeaders({ "Content-Type": "application/json", Accept: "application/json" }),
    body: JSON.stringify(body),
  });
  return handleResponse<T>(resp);
}

export async function apiDelete<T = void>(path: string): Promise<T> {
  const resp = await fetch(path, { method: "DELETE", headers: authHeaders() });
  return handleResponse<T>(resp);
}

export async function apiUpload<T>(path: string, formData: FormData): Promise<T> {
  const resp = await fetch(path, {
    method: "POST",
    headers: authHeaders({ Accept: "application/json" }),
    body: formData,
  });
  return handleResponse<T>(resp);
}

export async function apiFetchBlobUrl(path: string): Promise<string | null> {
  const resp = await fetch(path, { headers: authHeaders() });
  if (!resp.ok) return null;
  const blob = await resp.blob();
  return URL.createObjectURL(blob);
}
