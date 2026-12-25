/** Shared API client for Smruthi's FastAPI backend with Bearer session support. */

const TOKEN_KEY = "smruthi_owner_token";
let onUnauthorizedHandler = null;

export function setOnUnauthorized(handler) {
  onUnauthorizedHandler = handler;
}

export function getToken() {
  return sessionStorage.getItem(TOKEN_KEY) || "";
}

export function setToken(token) {
  if (token) {
    sessionStorage.setItem(TOKEN_KEY, token);
  } else {
    sessionStorage.removeItem(TOKEN_KEY);
  }
}

function authHeaders(extra = {}) {
  const headers = { ...extra };
  const token = getToken();
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  return headers;
}

async function handleResponse(resp) {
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
      // ignore parse errors
    }
    const err = new Error(detail);
    err.status = resp.status;
    throw err;
  }
  if (resp.status === 204) return null;
  return resp.json();
}

export async function apiGet(path) {
  const resp = await fetch(path, { headers: authHeaders({ Accept: "application/json" }) });
  return handleResponse(resp);
}

export async function apiPost(path, body = {}) {
  const resp = await fetch(path, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json", Accept: "application/json" }),
    body: JSON.stringify(body),
  });
  return handleResponse(resp);
}

export async function apiPut(path, body = {}) {
  const resp = await fetch(path, {
    method: "PUT",
    headers: authHeaders({ "Content-Type": "application/json", Accept: "application/json" }),
    body: JSON.stringify(body),
  });
  return handleResponse(resp);
}

export async function apiDelete(path) {
  const resp = await fetch(path, { method: "DELETE", headers: authHeaders() });
  return handleResponse(resp);
}

export async function apiUpload(path, formData) {
  const resp = await fetch(path, {
    method: "POST",
    headers: authHeaders({ Accept: "application/json" }),
    body: formData,
  });
  return handleResponse(resp);
}

export async function apiFetchBlobUrl(path) {
  const resp = await fetch(path, { headers: authHeaders() });
  if (!resp.ok) return null;
  const blob = await resp.blob();
  return URL.createObjectURL(blob);
}

export function showToast(message) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = message;
  el.classList.remove("hidden");
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => el.classList.add("hidden"), 2600);
}

export function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
