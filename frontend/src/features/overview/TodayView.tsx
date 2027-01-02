import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Archive,
  BookOpen,
  CalendarHeart,
  Check,
  CheckSquare,
  Flame,
  NotebookPen,
  Plus,
  RefreshCw,
} from "lucide-react";
import { apiDelete, apiGet, apiPost, apiPut } from "../../lib/apiClient";
import { useI18n } from "../../lib/i18n";
import type { NavTab, SavedView, TodayBookItem, TodayHabitItem, TodayOverview, TodayTaskItem } from "../../types/api";

interface TodayViewProps {
  refreshTrigger: number;
  savedViews?: SavedView[];
  onOpenQuickCapture: () => void;
  onOpenTab: (tab: NavTab) => void;
  onOpenNewJournal: () => void;
  onOpenJournalEntry: (entryId: string) => void;
  onOpenTask: (taskId: string) => void;
  onOpenBook: (bookId: string) => void;
  onOpenRecord: (recordId: string) => void;
  showToast: (msg: string) => void;
}

function localTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function TodayView({
  refreshTrigger,
  savedViews = [],
  onOpenQuickCapture,
  onOpenTab,
  onOpenNewJournal,
  onOpenJournalEntry,
  onOpenTask,
  onOpenBook,
  onOpenRecord,
  showToast,
}: TodayViewProps) {
  const { t, lang } = useI18n();
  const [todayIso] = useState(localTodayIso);
  const [data, setData] = useState<TodayOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiGet<TodayOverview>(`/api/overview/today?date=${encodeURIComponent(todayIso)}`);
      setData(res);
    } catch {
      // Keep last cached snapshot if offline
    } finally {
      setLoading(false);
    }
  }, [todayIso]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview, refreshTrigger]);

  async function handleToggleTask(task: TodayTaskItem) {
    setBusyId(task.id);
    try {
      await apiPost(`/api/tasks/${task.id}/toggle`, {});
      setData((prev) =>
        prev
          ? {
              ...prev,
              tasks: prev.tasks.filter((item) => item.id !== task.id),
              counts: {
                ...prev.counts,
                tasks_due_today: Math.max(0, prev.counts.tasks_due_today - (task.is_overdue ? 0 : 1)),
                tasks_overdue: Math.max(0, prev.counts.tasks_overdue - (task.is_overdue ? 1 : 0)),
              },
            }
          : prev,
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleHabit(habit: TodayHabitItem) {
    setBusyId(habit.id);
    const nextChecked = !habit.checked_today;
    try {
      if (nextChecked) {
        await apiPost(`/api/habits/${habit.id}/checkins`, { check_date: todayIso });
      } else {
        await apiDelete(`/api/habits/${habit.id}/checkins/${todayIso}`);
      }
      setData((prev) =>
        prev
          ? {
              ...prev,
              habits: prev.habits.map((item) =>
                item.id === habit.id ? { ...item, checked_today: nextChecked } : item,
              ),
              counts: {
                ...prev.counts,
                habits_completed_today: prev.counts.habits_completed_today + (nextChecked ? 1 : -1),
              },
            }
          : prev,
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleIncrementBook(book: TodayBookItem) {
    setBusyId(book.id);
    const rawNext = book.current_page + 10;
    const nextPage = book.total_pages ? Math.min(book.total_pages, rawNext) : rawNext;
    try {
      await apiPut(`/api/books/${book.id}`, { current_page: nextPage });
      const nextPct =
        book.total_pages && book.total_pages > 0
          ? Math.min(100, Math.round((nextPage / book.total_pages) * 100))
          : book.progress_percent;
      setData((prev) =>
        prev
          ? {
              ...prev,
              reading_books: prev.reading_books.map((item) =>
                item.id === book.id
                  ? { ...item, current_page: nextPage, progress_percent: nextPct }
                  : item,
              ),
            }
          : prev,
      );
      showToast(t("today_books_page_updated").replace("{page}", String(nextPage)));
    } finally {
      setBusyId(null);
    }
  }

  const formattedDate = new Intl.DateTimeFormat(lang === "kn" ? "kn-IN" : "en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date(`${todayIso}T00:00:00`));

  const latestTodayNote = data?.today_notes[0] ?? null;

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <section className="surface-card rounded-3xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{t("today_greeting")}</h1>
            <p className="text-sm text-[var(--text-muted)]">{formattedDate}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (latestTodayNote) {
                  onOpenJournalEntry(latestTodayNote.id);
                } else {
                  onOpenNewJournal();
                }
              }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3.5 py-2 text-sm font-semibold transition hover:border-[var(--accent-primary)] active:scale-95"
            >
              <NotebookPen className="h-4 w-4 text-[var(--accent-primary)]" />
              <span>{latestTodayNote ? t("today_open_note") : t("today_new_note")}</span>
            </button>
            <button
              type="button"
              onClick={onOpenQuickCapture}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-[var(--accent-primary)] px-4 py-2 text-sm font-semibold text-white shadow-sm transition active:scale-95"
            >
              <Plus className="h-4 w-4" />
              <span>{t("quick_capture")}</span>
            </button>
            <button
              type="button"
              onClick={() => void loadOverview()}
              aria-label={t("pending_sync")}
              className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] transition active:scale-95"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {/* Summary Metrics Grid (wraps cleanly, zero horizontal scroll) */}
        {data && (
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <button
              type="button"
              onClick={() => onOpenTab("tasks")}
              className="flex min-h-[56px] flex-col justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 px-3 py-2 text-left transition hover:border-[var(--border-strong)]"
            >
              <span className="text-xs font-medium text-[var(--text-muted)]">{t("nav_tasks")}</span>
              <span className="text-lg font-bold">
                {data.counts.tasks_due_today + data.counts.tasks_overdue}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onOpenTab("habits")}
              className="flex min-h-[56px] flex-col justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 px-3 py-2 text-left transition hover:border-[var(--border-strong)]"
            >
              <span className="text-xs font-medium text-[var(--text-muted)]">{t("nav_habits")}</span>
              <span className="text-lg font-bold">
                {data.counts.habits_completed_today}/{data.counts.habits_total}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onOpenTab("books")}
              className="flex min-h-[56px] flex-col justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 px-3 py-2 text-left transition hover:border-[var(--border-strong)]"
            >
              <span className="text-xs font-medium text-[var(--text-muted)]">{t("nav_books")}</span>
              <span className="text-lg font-bold">{data.counts.books_reading}</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenTab("records")}
              className="flex min-h-[56px] flex-col justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 px-3 py-2 text-left transition hover:border-[var(--border-strong)]"
            >
              <span className="text-xs font-medium text-[var(--text-muted)]">{t("nav_records")}</span>
              <span className="text-lg font-bold">{data.counts.records_expiring_soon}</span>
            </button>
          </div>
        )}

        {/* Reflowed Saved Views (zero horizontal scroll per AGENTS.md) */}
        {savedViews.length > 0 && (
          <div className="mt-3 border-t border-[var(--border-subtle)] pt-3">
            <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {t("today_saved_views")}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {savedViews.map((view) => (
                <button
                  key={view.id}
                  type="button"
                  onClick={() => onOpenTab(view.tab)}
                  className="inline-flex min-h-[36px] items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/80 px-3 py-1 text-xs font-semibold text-[var(--text-secondary)] transition hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)]"
                >
                  {view.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {loading && !data ? (
        <div className="surface-card min-h-40 animate-pulse rounded-3xl p-5" role="status" />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {/* Tasks Card */}
          <section className="surface-card min-w-0 rounded-3xl p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-bold">
                <CheckSquare className="h-4 w-4 text-sky-500" />
                <span>{t("today_tasks_heading")}</span>
              </h2>
              <button
                type="button"
                onClick={() => onOpenTab("tasks")}
                className="text-xs font-semibold text-[var(--accent-primary)] hover:underline"
              >
                {t("today_view_all")}
              </button>
            </div>
            {!data || data.tasks.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">{t("today_tasks_empty")}</p>
            ) : (
              <ul className="space-y-2">
                {data.tasks.map((task) => (
                  <li
                    key={task.id}
                    className="flex items-center gap-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 px-3 py-2"
                  >
                    <button
                      type="button"
                      disabled={busyId === task.id}
                      onClick={() => void handleToggleTask(task)}
                      aria-label={task.title}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] transition hover:border-[var(--accent-primary)]"
                    >
                      <Check className="h-3.5 w-3.5 opacity-30" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenTask(task.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="truncate text-sm font-medium">{task.title}</div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                        {task.due_date && <span>{task.due_date}</span>}
                        {task.is_overdue && (
                          <span className="rounded-md bg-rose-500/15 px-1.5 py-0.5 font-semibold text-rose-600 dark:text-rose-400">
                            {t("today_overdue_badge")}
                          </span>
                        )}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Habits Card */}
          <section className="surface-card min-w-0 rounded-3xl p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-bold">
                <Flame className="h-4 w-4 text-rose-500" />
                <span>{t("today_habits_heading")}</span>
              </h2>
              <button
                type="button"
                onClick={() => onOpenTab("habits")}
                className="text-xs font-semibold text-[var(--accent-primary)] hover:underline"
              >
                {t("today_view_all")}
              </button>
            </div>
            {!data || data.habits.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">{t("today_habits_empty")}</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {data.habits.map((habit) => (
                  <button
                    key={habit.id}
                    type="button"
                    disabled={busyId === habit.id}
                    onClick={() => void handleToggleHabit(habit)}
                    className={`inline-flex min-h-[44px] items-center gap-2 rounded-2xl border px-3 py-2 text-sm font-medium transition active:scale-95 ${
                      habit.checked_today
                        ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                        : "border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: habit.color }}
                    />
                    <span className="break-words text-left">{habit.name}</span>
                    {habit.checked_today && <Check className="h-4 w-4 shrink-0" />}
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Currently Reading Card */}
          <section className="surface-card min-w-0 rounded-3xl p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-bold">
                <BookOpen className="h-4 w-4 text-indigo-500" />
                <span>{t("today_books_heading")}</span>
              </h2>
              <button
                type="button"
                onClick={() => onOpenTab("books")}
                className="text-xs font-semibold text-[var(--accent-primary)] hover:underline"
              >
                {t("today_view_all")}
              </button>
            </div>
            {!data || data.reading_books.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">{t("today_books_empty")}</p>
            ) : (
              <div className="space-y-3">
                {data.reading_books.map((book) => (
                  <div
                    key={book.id}
                    className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenBook(book.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="truncate text-sm font-semibold">{book.title}</div>
                        <div className="truncate text-xs text-[var(--text-muted)]">
                          {book.author} · p.{book.current_page}
                          {book.total_pages ? `/${book.total_pages}` : ""} ({book.progress_percent}%)
                        </div>
                      </button>
                      <button
                        type="button"
                        disabled={busyId === book.id}
                        onClick={() => void handleIncrementBook(book)}
                        className="min-h-[36px] shrink-0 rounded-xl border border-[var(--accent-primary)] bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-bold text-[var(--accent-primary)] transition active:scale-95"
                      >
                        {t("today_books_plus_pages")}
                      </button>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--border-subtle)]">
                      <div
                        className="h-full rounded-full bg-[var(--accent-primary)] transition-all"
                        style={{ width: `${book.progress_percent}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Expiring Records Card */}
          <section className="surface-card min-w-0 rounded-3xl p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-bold">
                <Archive className="h-4 w-4 text-emerald-500" />
                <span>{t("today_records_heading")}</span>
              </h2>
              <button
                type="button"
                onClick={() => onOpenTab("records")}
                className="text-xs font-semibold text-[var(--accent-primary)] hover:underline"
              >
                {t("today_view_all")}
              </button>
            </div>
            {!data || data.expiring_records.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">{t("today_records_empty")}</p>
            ) : (
              <ul className="space-y-2">
                {data.expiring_records.map((rec) => (
                  <li key={rec.id}>
                    <button
                      type="button"
                      onClick={() => onOpenRecord(rec.id)}
                      className="flex w-full items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 px-3 py-2.5 text-left transition hover:border-[var(--border-strong)]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold">{rec.title}</div>
                        {rec.subtitle && (
                          <div className="truncate text-xs text-[var(--text-muted)]">{rec.subtitle}</div>
                        )}
                      </div>
                      {rec.expiry_or_next_date && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-amber-500/15 px-2 py-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          {rec.expiry_or_next_date}
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* On This Day Memories */}
      {data && (
        <section className="surface-card rounded-3xl p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-bold">
              <CalendarHeart className="h-4 w-4 text-amber-500" />
              <span>{t("today_on_this_day_heading")}</span>
            </h2>
            <button
              type="button"
              onClick={() => onOpenTab("journal")}
              className="text-xs font-semibold text-[var(--accent-primary)] hover:underline"
            >
              {t("today_view_all")}
            </button>
          </div>
          {data.on_this_day.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">{t("today_on_this_day_empty")}</p>
          ) : (
            <div className="grid gap-2.5 sm:grid-cols-2">
              {data.on_this_day.map((note) => (
                <button
                  key={note.id}
                  type="button"
                  onClick={() => onOpenJournalEntry(note.id)}
                  className="flex min-w-0 flex-col gap-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-3 text-left transition hover:border-[var(--border-strong)]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
                      {t("today_years_ago").replace("{years}", String(note.years_ago))} · {note.entry_date}
                    </span>
                  </div>
                  <div className="truncate text-sm font-semibold">
                    {note.title || note.entry_date}
                  </div>
                  {note.snippet && (
                    <p className="line-clamp-2 text-xs text-[var(--text-muted)]">{note.snippet}</p>
                  )}
                </button>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
