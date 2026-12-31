import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Calendar,
  CloudSun,
  Compass,
  Heart,
  Layers,
  Lightbulb,
  List,
  Map as MapIcon,
  MapPin,
  BarChart3,
  NotebookPen,
  Plus,
  Tag,
  Trash2,
} from "lucide-react";
import { AuthPhoto } from "../../components/AuthPhoto";
import { FanOutControls, TopBarAction } from "../../components/FanOutContext";
import { IconTile } from "../../components/IconTile";
import { SubtopicStrip } from "../../components/SubtopicStrip";
import { apiGet } from "../../lib/apiClient";
import { useI18n } from "../../lib/i18n";
import { consumeSharedDraft, type SharedDraft } from "../../lib/shareTarget";
import type { Attachment, JournalBook, JournalEntry, JournalTag } from "../../types/api";
import { journalEntryLocalDate, journalEntryLocalTime } from "../../lib/journalTime";
import { JournalCalendar } from "./JournalCalendar";
import { JournalDetailModal } from "./JournalDetailModal";
import { JournalEditorModal } from "./JournalEditorModal";
import { JournalTagChip } from "./JournalTagChip";
import { JournalTagManagerModal } from "./JournalTagManagerModal";
import { JournalMap } from "./JournalMap";
import { JournalWeatherBadge } from "./JournalWeatherBadge";
import { JournalFeatureViews } from "./JournalFeatureViews";

interface JournalViewProps {
  defaultBookId: string;
  openEntryId?: string | null;
  openNewTrigger?: number;
  onClearOpenEntryId?: () => void;
  onCreateTaskFromEntry?: (entry: JournalEntry) => void;
  showToast: (msg: string) => void;
}

type SubView = "timeline" | "calendar" | "map" | "trash" | "tags" | "trackers" | "weather";

export function JournalView({
  defaultBookId,
  openEntryId,
  openNewTrigger,
  onClearOpenEntryId,
  onCreateTaskFromEntry,
  showToast,
}: JournalViewProps) {
  const { t } = useI18n();
  const [books, setBooks] = useState<JournalBook[]>([]);
  const [tagDefinitions, setTagDefinitions] = useState<JournalTag[]>([]);
  const [selectedBook, setSelectedBook] = useState<string>("all");
  const [subView, setSubView] = useState<SubView>("calendar");
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [photos, setPhotos] = useState<Attachment[]>([]);
  const [loading, setLoading] = useState(true);
  const [detailEntry, setDetailEntry] = useState<JournalEntry | null>(null);
  const [editingEntry, setEditingEntry] = useState<JournalEntry | null | undefined>(undefined);
  const [newEntryDate, setNewEntryDate] = useState<string | undefined>(undefined);
  const [sharedDraft, setSharedDraft] = useState<SharedDraft | null>(null);
  const [showTagManager, setShowTagManager] = useState(false);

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
      if (subView === "trash") params.set("status", "trashed");
      const qs = params.toString();

      const [bookList, entryList, photoList, tagList] = await Promise.all([
        apiGet<JournalBook[]>("/api/journal/books"),
        apiGet<JournalEntry[]>(`/api/journal/entries${qs ? `?${qs}` : ""}`),
        apiGet<Attachment[]>("/api/media?entity_type=journal_entry&media_type=PHOTO").catch(() => []),
        apiGet<JournalTag[]>("/api/journal/tags").catch(() => []),
      ]);
      setBooks(bookList);
      setEntries(entryList);
      setPhotos(photoList);
      setTagDefinitions(tagList);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load journal");
    } finally {
      setLoading(false);
    }
  }, [selectedBook, subView, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (openNewTrigger && openNewTrigger > 0) {
      setNewEntryDate(undefined);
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

  const bookIcons = [BookOpen, Lightbulb, Compass, Heart, NotebookPen];
  const tagsByName = useMemo(
    () => new Map(tagDefinitions.map((tag) => [tag.name.toLocaleLowerCase(), tag])),
    [tagDefinitions],
  );

  return (
    <div className="space-y-3.5 sm:space-y-5">
      <TopBarAction>
        <div className="flex items-center gap-2">
          <IconTile
            icon={Tag}
            label={t("journal_manage_tags")}
            showLabel={false}
            className="!h-10 !w-10"
            onClick={() => {
              setShowTagManager(true);
            }}
          />
          <IconTile
            icon={Plus}
            label={t("journal_new")}
            tone="accent"
            showLabel={false}
            className="!h-10 !w-10"
            onClick={() => {
              setNewEntryDate(undefined);
              setEditingEntry(null);
            }}
          />
        </div>
      </TopBarAction>

      <FanOutControls>
        <SubtopicStrip label={t("journal_title")}>
            <IconTile
              icon={List}
              label={t("journal_view_list")}
              size="sm"
              showLabel={false}
              active={subView === "timeline"}
              onClick={() => {
                setSubView("timeline");
              }}
            />
            <IconTile
              icon={Calendar}
              label={t("journal_view_calendar")}
              size="sm"
              showLabel={false}
              active={subView === "calendar"}
              onClick={() => {
                setSubView("calendar");
              }}
            />
            <IconTile
              icon={MapIcon}
              label={t("journal_view_map")}
              size="sm"
              showLabel={false}
              active={subView === "map"}
              onClick={() => {
                setSubView("map");
              }}
            />
            <IconTile
              icon={Trash2}
              label={t("journal_view_trash")}
              size="sm"
              showLabel={false}
              active={subView === "trash"}
              onClick={() => {
                setSubView("trash");
              }}
            />
            <IconTile
              icon={Tag}
              label={t("journal_view_tags")}
              size="sm"
              showLabel={false}
              active={subView === "tags"}
              onClick={() => {
                setSubView("tags");
              }}
            />
            <IconTile
              icon={BarChart3}
              label={t("journal_view_trackers")}
              size="sm"
              showLabel={false}
              active={subView === "trackers"}
              onClick={() => {
                setSubView("trackers");
              }}
            />
            <IconTile
              icon={CloudSun}
              label={t("journal_view_weather")}
              size="sm"
              showLabel={false}
              active={subView === "weather"}
              onClick={() => {
                setSubView("weather");
              }}
            />
          <span aria-hidden="true" className="mx-1 h-8 w-px shrink-0 bg-[var(--border-subtle)]" />
            <IconTile
              icon={Layers}
              label={t("journal_all_books")}
              size="sm"
              active={selectedBook === "all" && subView !== "trash"}
              onClick={() => {
                setSelectedBook("all");
                if (subView === "trash") setSubView("timeline");
              }}
            />
            {books.map((book, idx) => (
              <IconTile
                key={book.id}
                icon={bookIcons[idx % bookIcons.length]}
                label={book.name}
                size="sm"
                active={selectedBook === book.id && subView !== "trash"}
                onClick={() => {
                  setSelectedBook(book.id);
                  if (subView === "trash") setSubView("timeline");
                }}
              />
            ))}
        </SubtopicStrip>
      </FanOutControls>

      {/* Sub-Views */}
      {subView === "tags" || subView === "trackers" || subView === "weather" ? (
        loading ? (
          <div className="surface-card h-48 animate-pulse rounded-3xl" />
        ) : (
          <JournalFeatureViews
            view={subView}
            entries={entries}
            tagDefinitions={tagDefinitions}
            photosByEntryId={photosByEntryId}
            onOpenEntry={setDetailEntry}
            onManageTags={() => setShowTagManager(true)}
          />
        )
      ) : subView === "calendar" ? (
        <JournalCalendar
          entries={entries}
          photosByEntryId={photosByEntryId}
          onOpenEntry={setDetailEntry}
          onAddEntry={(date) => {
            setNewEntryDate(date);
            setEditingEntry(null);
          }}
        />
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
          <NotebookPen className="h-10 w-10 text-[var(--accent-primary)]" />
          <h2 className="mt-3 text-lg font-semibold">
            {subView === "trash" ? t("journal_empty_trash") : t("journal_empty_title")}
          </h2>
          <p className="mt-1 max-w-sm text-sm text-[var(--text-muted)]">
            {subView === "trash"
              ? t("journal_empty_trash_desc")
              : t("journal_empty_desc")}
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
                className="surface-card group cursor-pointer overflow-hidden rounded-3xl p-5 transition hover:-translate-y-0.5 hover:border-[var(--accent-primary)]"
              >
                <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 font-semibold text-[var(--accent-primary)]">
                      {bookMap[entry.journal_id] || entry.journal_id}
                    </span>
                    <span className="font-medium">{journalEntryLocalDate(entry)}</span>
                    <span>·</span>
                    <span>{journalEntryLocalTime(entry)}</span>
                  </div>
                  {entry.location && (
                    <span className="inline-flex items-center gap-1 truncate text-amber-600 dark:text-amber-400">
                      <MapPin className="h-3 w-3 shrink-0" />
                      <span className="truncate">{entry.location.place_name}</span>
                    </span>
                  )}
                </div>

                <h3 className="mt-2.5 text-lg font-bold leading-snug group-hover:text-[var(--accent-primary)]">
                  {entry.title || "(Untitled Entry)"}
                </h3>

                {entry.body && (
                  <p className="mt-1.5 line-clamp-3 text-sm leading-relaxed text-[var(--text-secondary)]">
                    {entry.body}
                  </p>
                )}

                {entry.weather && <JournalWeatherBadge weather={entry.weather} label={t("journal_weather")} />}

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
                      <JournalTagChip
                        key={tag}
                        name={tag}
                        definition={tagsByName.get(tag.toLocaleLowerCase())}
                        className="!px-2.5 !py-0.5 !text-[11px]"
                      />
                    ))}
                  </div>
                )}

                {(entry.tracker_values || []).length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {(entry.tracker_values || []).map((tracker) => (
                      <span
                        key={tracker.tag_id}
                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-1 text-[11px] text-[var(--text-secondary)]"
                      >
                        <span className="font-medium">{tracker.tag_name}</span>
                        <span className="ml-1.5 font-semibold">{tracker.value}</span>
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
          tagDefinitions={tagDefinitions}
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
          initialEntryDate={editingEntry === null ? newEntryDate : undefined}
          entry={editingEntry}
          tagDefinitions={tagDefinitions}
          sharedDraft={editingEntry === null ? sharedDraft : null}
          onClose={() => {
            setSharedDraft(null);
            setNewEntryDate(undefined);
            setEditingEntry(undefined);
          }}
          onSaved={() => {
            setSharedDraft(null);
            setNewEntryDate(undefined);
            setEditingEntry(undefined);
            void loadData();
          }}
          showToast={showToast}
        />
      )}

      {showTagManager && (
        <JournalTagManagerModal
          tags={tagDefinitions}
          onClose={() => setShowTagManager(false)}
          onChanged={() => void loadData()}
          showToast={showToast}
        />
      )}
    </div>
  );
}
