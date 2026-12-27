import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Calendar,
  List,
  Map as MapIcon,
  MapPin,
  NotebookPen,
  Plus,
  Search,
  Tag,
  Trash2,
} from "lucide-react";
import { AuthPhoto } from "../../components/AuthPhoto";
import { apiGet } from "../../lib/apiClient";
import { consumeSharedDraft, type SharedDraft } from "../../lib/shareTarget";
import type { Attachment, JournalBook, JournalEntry } from "../../types/api";
import { JournalCalendar } from "./JournalCalendar";
import { JournalDetailModal } from "./JournalDetailModal";
import { JournalEditorModal } from "./JournalEditorModal";
import { JournalMap } from "./JournalMap";

interface JournalViewProps {
  defaultBookId: string;
  openEntryId?: string | null;
  openNewTrigger?: number;
  onClearOpenEntryId?: () => void;
  onCreateTaskFromEntry?: (entry: JournalEntry) => void;
  showToast: (msg: string) => void;
}

type SubView = "timeline" | "calendar" | "map" | "trash";

export function JournalView({
  defaultBookId,
  openEntryId,
  openNewTrigger,
  onClearOpenEntryId,
  onCreateTaskFromEntry,
  showToast,
}: JournalViewProps) {
  const [books, setBooks] = useState<JournalBook[]>([]);
  const [selectedBook, setSelectedBook] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [subView, setSubView] = useState<SubView>("timeline");
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [photos, setPhotos] = useState<Attachment[]>([]);
  const [loading, setLoading] = useState(true);
  const [detailEntry, setDetailEntry] = useState<JournalEntry | null>(null);
  const [editingEntry, setEditingEntry] = useState<JournalEntry | null | undefined>(undefined);
  const [sharedDraft, setSharedDraft] = useState<SharedDraft | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("shared") === "1") {
      consumeSharedDraft().then((draft) => {
        if (draft) {
          setSharedDraft(draft);
          setEditingEntry(null);
          showToast("Loaded shared content into new entry");
        }
        window.history.replaceState({}, "", "/?tab=journal");
      });
    }
  }, [showToast]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (selectedBook !== "all") params.set("book_id", selectedBook);
      if (searchQuery.trim()) params.set("q", searchQuery.trim());
      if (subView === "trash") params.set("status", "trashed");
      const qs = params.toString();

      const [bookList, entryList, photoList] = await Promise.all([
        apiGet<JournalBook[]>("/api/journal/books"),
        apiGet<JournalEntry[]>(`/api/journal/entries${qs ? `?${qs}` : ""}`),
        apiGet<Attachment[]>("/api/media?entity_type=journal_entry&media_type=PHOTO").catch(() => []),
      ]);
      setBooks(bookList);
      setEntries(entryList);
      setPhotos(photoList);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load journal");
    } finally {
      setLoading(false);
    }
  }, [selectedBook, searchQuery, subView, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (openNewTrigger && openNewTrigger > 0) {
      setEditingEntry(null);
    }
  }, [openNewTrigger]);

  useEffect(() => {
    if (!openEntryId) return;
    apiGet<JournalEntry>(`/api/journal/entries/${encodeURIComponent(openEntryId)}`)
      .then((entry) => {
        setDetailEntry(entry);
        onClearOpenEntryId?.();
      })
      .catch(() => onClearOpenEntryId?.());
  }, [openEntryId, onClearOpenEntryId]);

  const photosByEntryId = useMemo(() => {
    const map: Record<string, Attachment[]> = {};
    for (const p of photos) {
      if (!map[p.entity_id]) map[p.entity_id] = [];
      map[p.entity_id].push(p);
    }
    return map;
  }, [photos]);

  const bookMap = useMemo(() => {
    const m: Record<string, string> = {};
    for (const b of books) m[b.id] = b.name;
    return m;
  }, [books]);

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="surface-card rounded-3xl p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/15 px-3 py-1 text-xs font-semibold text-indigo-600 dark:text-indigo-300">
              <NotebookPen className="h-3.5 w-3.5" />
              <span>Memories & Reflections</span>
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight">Journal</h1>
          </div>
          <button
            type="button"
            onClick={() => setEditingEntry(null)}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-600 to-indigo-500 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-indigo-500/25 transition hover:brightness-110"
          >
            <Plus className="h-4 w-4" />
            <span>New Entry</span>
          </button>
        </div>

        {/* Book Filter Chips */}
        <div className="mt-4 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedBook("all")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              selectedBook === "all"
                ? "bg-indigo-600 text-white"
                : "bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            All Books
          </button>
          {books.map((book) => (
            <button
              key={book.id}
              type="button"
              onClick={() => setSelectedBook(book.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                selectedBook === book.id
                  ? "bg-indigo-600 text-white"
                  : "bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {book.name}
            </button>
          ))}
        </div>

        {/* Search + Sub-view Switcher */}
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter entries by title, body, or #tag…"
              className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] py-2 pl-10 pr-4 text-sm outline-none focus:border-indigo-500"
            />
          </div>

          <div className="inline-flex rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-1">
            {(
              [
                { id: "timeline", label: "List", icon: List },
                { id: "calendar", label: "Calendar", icon: Calendar },
                { id: "map", label: "Map", icon: MapIcon },
                { id: "trash", label: "Trash", icon: Trash2 },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = subView === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSubView(tab.id)}
                  className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                      : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Sub-Views */}
      {subView === "calendar" ? (
        <JournalCalendar entries={entries} photosByEntryId={photosByEntryId} onOpenEntry={setDetailEntry} />
      ) : subView === "map" ? (
        <JournalMap entries={entries} photosByEntryId={photosByEntryId} onOpenEntry={setDetailEntry} />
      ) : loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="surface-card h-44 animate-pulse rounded-3xl p-5" />
          ))}
        </div>
      ) : entries.length === 0 ? (
        <div className="surface-card flex flex-col items-center justify-center rounded-3xl px-6 py-16 text-center">
          <NotebookPen className="h-10 w-10 text-indigo-400" />
          <h2 className="mt-3 text-lg font-semibold">
            {subView === "trash" ? "Trash is empty" : "No journal entries found"}
          </h2>
          <p className="mt-1 max-w-sm text-sm text-[var(--text-muted)]">
            {subView === "trash"
              ? "Deleted entries stay safely recoverable here."
              : "Tap New Entry to capture today’s reflection, city, and photos."}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {entries.map((entry) => {
            const entryPhotos = photosByEntryId[entry.id] || [];
            return (
              <article
                key={entry.id}
                onClick={() => setDetailEntry(entry)}
                className="surface-card group cursor-pointer overflow-hidden rounded-3xl p-5 transition hover:-translate-y-0.5 hover:border-indigo-400/60"
              >
                <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-indigo-500/15 px-2.5 py-0.5 font-semibold text-indigo-600 dark:text-indigo-300">
                      {bookMap[entry.journal_id] || entry.journal_id}
                    </span>
                    <span className="font-medium">{entry.entry_date}</span>
                    <span>·</span>
                    <span>{entry.time_label}</span>
                  </div>
                  {entry.location && (
                    <span className="inline-flex items-center gap-1 truncate text-amber-600 dark:text-amber-400">
                      <MapPin className="h-3 w-3 shrink-0" />
                      <span className="truncate">{entry.location.place_name}</span>
                    </span>
                  )}
                </div>

                <h3 className="mt-2.5 text-lg font-bold leading-snug group-hover:text-indigo-500">
                  {entry.title || "(Untitled Entry)"}
                </h3>

                {entry.body && (
                  <p className="mt-1.5 line-clamp-3 text-sm leading-relaxed text-[var(--text-secondary)]">
                    {entry.body}
                  </p>
                )}

                {entryPhotos.length > 0 && (
                  <div className="mt-3.5 flex gap-2 overflow-x-auto pb-1">
                    {entryPhotos.slice(0, 4).map((p) => (
                      <AuthPhoto
                        key={p.id}
                        src={`/api/media/${encodeURIComponent(p.id)}/thumbnail?size=256`}
                        alt={p.original_filename}
                        className="h-20 w-20 shrink-0 rounded-2xl object-cover"
                      />
                    ))}
                    {entryPhotos.length > 4 && (
                      <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-[var(--bg-subtle)] text-xs font-bold text-[var(--text-muted)]">
                        +{entryPhotos.length - 4}
                      </div>
                    )}
                  </div>
                )}

                {entry.tags.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {entry.tags.slice(0, 5).map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-subtle)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)]"
                      >
                        <Tag className="h-2.5 w-2.5" />
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {detailEntry && (
        <JournalDetailModal
          entry={detailEntry}
          books={books}
          onClose={() => setDetailEntry(null)}
          onEdit={(e) => {
            setDetailEntry(null);
            setEditingEntry(e);
          }}
          onCreateTask={onCreateTaskFromEntry}
          onChanged={() => void loadData()}
          showToast={showToast}
        />
      )}

      {editingEntry !== undefined && (
        <JournalEditorModal
          books={books}
          defaultBookId={selectedBook !== "all" ? selectedBook : defaultBookId}
          entry={editingEntry}
          sharedDraft={editingEntry === null ? sharedDraft : null}
          onClose={() => {
            setSharedDraft(null);
            setEditingEntry(undefined);
          }}
          onSaved={() => {
            setSharedDraft(null);
            setEditingEntry(undefined);
            void loadData();
          }}
          showToast={showToast}
        />
      )}
    </div>
  );
}
