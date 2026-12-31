import Dexie, { type Table } from "dexie";
import type {
  BookItem,
  Habit,
  JournalEntry,
  RecordItem,
  SearchEntityType,
  SearchHit,
  SearchResponse,
  TaskItem,
} from "../types/api";
import { journalEntryLocalDate } from "./journalTime";

export interface ApiCacheEntry {
  key: string;
  data: unknown;
  updatedAt: number;
}

export interface OutboxUploadField {
  name: string;
  value: string;
}

export interface SyncOutboxItem {
  seq?: number;
  id: string;
  kind: "json" | "upload";
  method: "POST" | "PUT" | "DELETE";
  path: string;
  body?: unknown;
  uploadFields?: OutboxUploadField[];
  fileFieldName?: string;
  fileName?: string;
  fileType?: string;
  fileBlob?: Blob;
  createdAt: number;
  attempts: number;
  lastError?: string | null;
}

export class SmruthiOfflineDB extends Dexie {
  apiCache!: Table<ApiCacheEntry, string>;
  syncOutbox!: Table<SyncOutboxItem, number>;

  constructor() {
    super("smruthi_offline_v1");
    this.version(1).stores({
      apiCache: "key, updatedAt",
      syncOutbox: "++seq, id, path, createdAt",
    });
  }
}

export const offlineDb = new SmruthiOfflineDB();

export function generateClientId(prefix: string): string {
  const rand =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().slice(0, 12)
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  return `${prefix}-${rand}`;
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.storage?.persist) {
    return false;
  }
  try {
    const already = await navigator.storage.persisted?.();
    if (already) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export async function readApiCache<T>(key: string): Promise<T | undefined> {
  const entry = await offlineDb.apiCache.get(key);
  return entry ? (entry.data as T) : undefined;
}

export async function writeApiCache(key: string, data: unknown): Promise<void> {
  await offlineDb.apiCache.put({ key, data, updatedAt: Date.now() });
}

export async function clearApiCache(): Promise<void> {
  await offlineDb.apiCache.clear();
}

export async function getCacheStats(): Promise<{ cachedEntries: number; pendingOutbox: number }> {
  const [cachedEntries, pendingOutbox] = await Promise.all([
    offlineDb.apiCache.count(),
    offlineDb.syncOutbox.count(),
  ]);
  return { cachedEntries, pendingOutbox };
}

/** Apply an optimistic local cache update for common collection endpoints when offline. */
export async function applyOptimisticCacheUpdate(
  method: "POST" | "PUT" | "DELETE",
  path: string,
  payload: unknown,
): Promise<void> {
  const nowIso = new Date().toISOString();

  // Journal entry create
  if (method === "POST" && path === "/api/journal/entries" && payload && typeof payload === "object") {
    const p = payload as Record<string, unknown>;
    const optimistic: JournalEntry = {
      id: String(p.id || generateClientId("entry")),
      journal_id: String(p.journal_id || "daily"),
      title: String(p.title || ""),
      body: String(p.body || ""),
      entry_date: String(p.entry_date || nowIso.slice(0, 10)),
      time_label: String(p.time_label || "12:00"),
      entry_at_utc: (p.entry_at_utc as string | null) || null,
      tags: Array.isArray(p.tags) ? (p.tags as string[]) : [],
      tracker_values: Array.isArray(p.tracker_values)
        ? (p.tracker_values as JournalEntry["tracker_values"])
        : [],
      media: [],
      location: (p.location as JournalEntry["location"]) || null,
      trashed_at_ms: null,
    };
    const existing = (await readApiCache<JournalEntry[]>("/api/journal/entries")) || [];
    await writeApiCache("/api/journal/entries", [optimistic, ...existing.filter((e) => e.id !== optimistic.id)]);
    return;
  }

  // Task create
  if (method === "POST" && path === "/api/tasks" && payload && typeof payload === "object") {
    const p = payload as Record<string, unknown>;
    const optimistic: TaskItem = {
      id: String(p.id || generateClientId("task")),
      title: String(p.title || ""),
      description: String(p.description || ""),
      due_date: (p.due_date as string | null) || null,
      reminder_time: (p.reminder_time as string | null) || null,
      priority: Number(p.priority || 4),
      project_id: (p.project_id as string | null) || null,
      source_entry_id: (p.source_entry_id as string | null) || null,
      is_completed: false,
      completed_at: null,
      recurrence: (p.recurrence as TaskItem["recurrence"]) || "none",
      position: 0,
      created_at: nowIso,
      updated_at: nowIso,
      label_ids: [],
      subtasks: Array.isArray(p.subtasks)
        ? (p.subtasks as string[]).map((title, idx) => ({
            id: generateClientId("sub"),
            task_id: String(p.id || ""),
            title,
            is_completed: false,
            position: idx,
          }))
        : [],
    };
    const key = "/api/tasks?include_completed=true";
    const existing = (await readApiCache<TaskItem[]>(key)) || [];
    await writeApiCache(key, [optimistic, ...existing.filter((t) => t.id !== optimistic.id)]);
    return;
  }

  // Task toggle
  const toggleMatch = path.match(/^\/api\/tasks\/([^/]+)\/toggle$/);
  if (method === "POST" && toggleMatch) {
    const taskId = decodeURIComponent(toggleMatch[1]);
    const key = "/api/tasks?include_completed=true";
    const existing = await readApiCache<TaskItem[]>(key);
    if (existing) {
      await writeApiCache(
        key,
        existing.map((t) => (t.id === taskId ? { ...t, is_completed: !t.is_completed } : t)),
      );
    }
    return;
  }

  // Habit create
  if (method === "POST" && path === "/api/habits" && payload && typeof payload === "object") {
    const p = payload as Record<string, unknown>;
    const today = nowIso.slice(0, 10);
    const optimistic: Habit = {
      id: String(p.id || generateClientId("hab")),
      name: String(p.name || ""),
      color: String(p.color || "#10b981"),
      sort_order: 99,
      is_archived: false,
      created_at: nowIso,
      checked_today: false,
      days: [{ date: today, completed: false }],
    };
    const existing = (await readApiCache<Habit[]>("/api/habits")) || [];
    await writeApiCache("/api/habits", [...existing, optimistic]);
    return;
  }

  // Habit check-in / undo
  const checkinPostMatch = path.match(/^\/api\/habits\/([^/]+)\/checkins$/);
  if (method === "POST" && checkinPostMatch) {
    const habitId = decodeURIComponent(checkinPostMatch[1]);
    const checkDate = ((payload as Record<string, unknown>)?.check_date as string) || nowIso.slice(0, 10);
    const existing = await readApiCache<Habit[]>("/api/habits");
    if (existing) {
      await writeApiCache(
        "/api/habits",
        existing.map((h) =>
          h.id === habitId
            ? {
                ...h,
                checked_today: checkDate === nowIso.slice(0, 10) ? true : h.checked_today,
                days: h.days.map((d) => (d.date === checkDate ? { ...d, completed: true } : d)),
              }
            : h,
        ),
      );
    }
    return;
  }

  const checkinDelMatch = path.match(/^\/api\/habits\/([^/]+)\/checkins\/([^/]+)$/);
  if (method === "DELETE" && checkinDelMatch) {
    const habitId = decodeURIComponent(checkinDelMatch[1]);
    const checkDate = decodeURIComponent(checkinDelMatch[2]);
    const existing = await readApiCache<Habit[]>("/api/habits");
    if (existing) {
      await writeApiCache(
        "/api/habits",
        existing.map((h) =>
          h.id === habitId
            ? {
                ...h,
                checked_today: checkDate === nowIso.slice(0, 10) ? false : h.checked_today,
                days: h.days.map((d) => (d.date === checkDate ? { ...d, completed: false } : d)),
              }
            : h,
        ),
      );
    }
    return;
  }

  // Record create
  if (method === "POST" && path === "/api/records" && payload && typeof payload === "object") {
    const p = payload as Record<string, unknown>;
    const optimistic: RecordItem = {
      id: String(p.id || generateClientId("rec")),
      record_type: (p.record_type as RecordItem["record_type"]) || "item",
      title: String(p.title || ""),
      subtitle: String(p.subtitle || ""),
      status: String(p.status || "active"),
      location_or_storage: String(p.location_or_storage || ""),
      primary_date: (p.primary_date as string | null) || null,
      expiry_or_next_date: (p.expiry_or_next_date as string | null) || null,
      rating: (p.rating as number | null) || null,
      notes: String(p.notes || ""),
      tags: Array.isArray(p.tags) ? (p.tags as string[]) : [],
      attributes: (p.attributes as Record<string, string>) || {},
      created_at: nowIso,
      updated_at: nowIso,
    };
    const existing = (await readApiCache<RecordItem[]>("/api/records")) || [];
    await writeApiCache("/api/records", [optimistic, ...existing.filter((r) => r.id !== optimistic.id)]);
    return;
  }

  // Book create
  if (method === "POST" && path === "/api/books" && payload && typeof payload === "object") {
    const p = payload as Record<string, unknown>;
    const optimistic: BookItem = {
      id: String(p.id || generateClientId("book")),
      title: String(p.title || ""),
      author: String(p.author || ""),
      isbn: String(p.isbn || ""),
      format: (p.format as BookItem["format"]) || "physical",
      language: String(p.language || "English"),
      status: (p.status as BookItem["status"]) || "to_read",
      total_pages: (p.total_pages as number | null) || null,
      current_page: Number(p.current_page || 0),
      progress_percent: 0,
      rating: (p.rating as number | null) || null,
      started_on: null,
      finished_on: null,
      lent_to: String(p.lent_to || ""),
      lent_on: null,
      shelf_location: String(p.shelf_location || ""),
      tags: Array.isArray(p.tags) ? (p.tags as string[]) : [],
      review: String(p.review || ""),
      notes: [],
      created_at: nowIso,
      updated_at: nowIso,
    };
    const existing = (await readApiCache<BookItem[]>("/api/books")) || [];
    await writeApiCache("/api/books", [optimistic, ...existing.filter((b) => b.id !== optimistic.id)]);
  }
}

/** Client-side Universal Search over cached IndexedDB collections when offline. */
export async function searchOfflineCache(rawQuery: string, limit = 8): Promise<SearchResponse> {
  const q = rawQuery.trim().toLowerCase();
  const groups: Partial<Record<SearchEntityType, SearchHit[]>> = {};
  if (!q) return { query: rawQuery, total: 0, groups };

  const [entries, records, books, tasks, habits] = await Promise.all([
    readApiCache<JournalEntry[]>("/api/journal/entries"),
    readApiCache<RecordItem[]>("/api/records"),
    readApiCache<BookItem[]>("/api/books"),
    readApiCache<TaskItem[]>("/api/tasks?include_completed=true"),
    readApiCache<Habit[]>("/api/habits"),
  ]);

  if (entries) {
    const hits = entries
      .filter(
        (e) =>
          !e.trashed_at_ms &&
          `${e.title} ${e.body} ${e.tags.join(" ")} ${e.location?.place_name || ""}`.toLowerCase().includes(q),
      )
      .slice(0, limit)
      .map<SearchHit>((e) => ({
        id: e.id,
        entity_type: "journal",
        title: e.title || "(Untitled)",
        subtitle: journalEntryLocalDate(e),
        snippet: e.body.slice(0, 120),
        badge: "Offline",
        entry_at_utc: e.entry_at_utc,
      }));
    if (hits.length) groups.journal = hits;
  }

  if (records) {
    const hits = records
      .filter((r) =>
        `${r.title} ${r.subtitle} ${r.location_or_storage} ${r.notes} ${r.tags.join(" ")}`.toLowerCase().includes(q),
      )
      .slice(0, limit)
      .map<SearchHit>((r) => ({
        id: r.id,
        entity_type: "record",
        title: r.title,
        subtitle: r.subtitle || r.location_or_storage,
        snippet: r.notes.slice(0, 120),
        badge: r.record_type,
      }));
    if (hits.length) groups.record = hits;
  }

  if (books) {
    const hits = books
      .filter((b) => `${b.title} ${b.author} ${b.review} ${b.tags.join(" ")}`.toLowerCase().includes(q))
      .slice(0, limit)
      .map<SearchHit>((b) => ({
        id: b.id,
        entity_type: "book",
        title: b.title,
        subtitle: b.author,
        snippet: b.review.slice(0, 120),
        badge: b.status,
      }));
    if (hits.length) groups.book = hits;
  }

  if (tasks) {
    const hits = tasks
      .filter((t) => `${t.title} ${t.description}`.toLowerCase().includes(q))
      .slice(0, limit)
      .map<SearchHit>((t) => ({
        id: t.id,
        entity_type: "task",
        title: t.title,
        subtitle: t.due_date || "",
        snippet: t.description.slice(0, 120),
        badge: `P${t.priority}`,
      }));
    if (hits.length) groups.task = hits;
  }

  if (habits) {
    const hits = habits
      .filter((h) => h.name.toLowerCase().includes(q))
      .slice(0, limit)
      .map<SearchHit>((h) => ({
        id: h.id,
        entity_type: "habit",
        title: h.name,
        subtitle: h.checked_today ? "Done today" : "Pending today",
        snippet: "",
        badge: "Habit",
      }));
    if (hits.length) groups.habit = hits;
  }

  const total = Object.values(groups).reduce((acc, arr) => acc + (arr?.length || 0), 0);
  return { query: rawQuery, total, groups };
}
