import { useEffect, useRef, useState } from "react";
import { Archive, CheckSquare, Mic, NotebookPen, X } from "lucide-react";
import { apiPost } from "../lib/apiClient";
import { useI18n } from "../lib/i18n";
import type { NavTab } from "../types/api";

interface QuickCaptureSheetProps {
  open: boolean;
  defaultJournalBook: string;
  defaultTaskPriority: number;
  onClose: () => void;
  onCaptured: (kind: "note" | "task") => void;
  onNavigateTab: (tab: NavTab) => void;
  showToast: (msg: string) => void;
}

function nowDateAndTime(): { dateIso: string; timeLabel: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  return { dateIso: `${y}-${m}-${d}`, timeLabel: `${hh}:${mm}` };
}

export function QuickCaptureSheet({
  open,
  defaultJournalBook,
  defaultTaskPriority,
  onClose,
  onCaptured,
  onNavigateTab,
  showToast,
}: QuickCaptureSheetProps) {
  const { t } = useI18n();
  const [mode, setMode] = useState<"note" | "task">("note");
  const [noteTitle, setNoteTitle] = useState("");
  const [noteBody, setNoteBody] = useState("");
  const [noteTags, setNoteTags] = useState("");
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDueDate, setTaskDueDate] = useState(() => nowDateAndTime().dateIso);
  const [taskPriority, setTaskPriority] = useState(defaultTaskPriority);
  const [saving, setSaving] = useState(false);
  const focusRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!open) return;
    setTaskDueDate(nowDateAndTime().dateIso);
    setTaskPriority(defaultTaskPriority);
    window.setTimeout(() => focusRef.current?.focus(), 30);
  }, [open, defaultTaskPriority, mode]);

  if (!open) return null;

  async function handleSaveNote(ev: React.FormEvent) {
    ev.preventDefault();
    if (!noteTitle.trim() && !noteBody.trim()) return;
    setSaving(true);
    try {
      const { dateIso, timeLabel } = nowDateAndTime();
      const tags = noteTags
        .split(",")
        .map((item) => item.trim().replace(/^#/, ""))
        .filter(Boolean);
      await apiPost("/api/journal/entries", {
        journal_id: defaultJournalBook || "daily",
        title: noteTitle.trim(),
        body: noteBody.trim(),
        entry_date: dateIso,
        time_label: timeLabel,
        tags,
      });
      setNoteTitle("");
      setNoteBody("");
      setNoteTags("");
      showToast(t("quick_capture_note_saved"));
      onCaptured("note");
      onClose();
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveTask(ev: React.FormEvent) {
    ev.preventDefault();
    if (!taskTitle.trim()) return;
    setSaving(true);
    try {
      await apiPost("/api/tasks", {
        title: taskTitle.trim(),
        due_date: taskDueDate || null,
        priority: taskPriority,
      });
      setTaskTitle("");
      showToast(t("quick_capture_task_saved"));
      onCaptured("task");
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="motion-backdrop fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-3 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="motion-dialog surface-card flex max-h-[85vh] w-full max-w-lg flex-col overflow-y-auto rounded-3xl p-4 shadow-2xl sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold">{t("quick_capture_title")}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("books_cancel")}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setMode("note")}
            className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border text-sm font-semibold transition ${
              mode === "note"
                ? "border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 text-[var(--text-secondary)]"
            }`}
          >
            <NotebookPen className="h-4 w-4" />
            <span>{t("quick_capture_note")}</span>
          </button>
          <button
            type="button"
            onClick={() => setMode("task")}
            className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border text-sm font-semibold transition ${
              mode === "task"
                ? "border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 text-[var(--text-secondary)]"
            }`}
          >
            <CheckSquare className="h-4 w-4" />
            <span>{t("quick_capture_task")}</span>
          </button>
        </div>

        {mode === "note" ? (
          <form onSubmit={handleSaveNote} className="mt-3 space-y-3">
            <input
              type="text"
              value={noteTitle}
              onChange={(e) => setNoteTitle(e.target.value)}
              placeholder={t("quick_capture_note_title_placeholder")}
              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--accent-primary)]"
            />
            <textarea
              ref={focusRef as React.RefObject<HTMLTextAreaElement>}
              rows={4}
              value={noteBody}
              onChange={(e) => setNoteBody(e.target.value)}
              placeholder={t("quick_capture_note_body_placeholder")}
              className="w-full resize-none rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--accent-primary)]"
            />
            <input
              type="text"
              value={noteTags}
              onChange={(e) => setNoteTags(e.target.value)}
              placeholder={t("quick_capture_tags_placeholder")}
              className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2 text-sm outline-none focus:border-[var(--accent-primary)]"
            />
            <button
              type="submit"
              disabled={saving || (!noteTitle.trim() && !noteBody.trim())}
              className="min-h-[44px] w-full rounded-2xl bg-[var(--accent-primary)] px-4 py-2.5 text-sm font-semibold text-white transition active:scale-95 disabled:opacity-50"
            >
              {t("quick_capture_save_note")}
            </button>
          </form>
        ) : (
          <form onSubmit={handleSaveTask} className="mt-3 space-y-3">
            <input
              ref={focusRef as React.RefObject<HTMLInputElement>}
              type="text"
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder={t("quick_capture_task_placeholder")}
              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--accent-primary)]"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[var(--text-muted)]">{t("tasks_due_date")}</span>
                <input
                  type="date"
                  value={taskDueDate}
                  onChange={(e) => setTaskDueDate(e.target.value)}
                  className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-sm outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[var(--text-muted)]">{t("tasks_priority")}</span>
                <select
                  value={taskPriority}
                  onChange={(e) => setTaskPriority(Number(e.target.value))}
                  className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-sm outline-none"
                >
                  <option value={1}>{t("tasks_priority_urgent")}</option>
                  <option value={2}>{t("tasks_priority_high")}</option>
                  <option value={3}>{t("tasks_priority_medium")}</option>
                  <option value={4}>{t("tasks_priority_normal")}</option>
                </select>
              </label>
            </div>
            <button
              type="submit"
              disabled={saving || !taskTitle.trim()}
              className="min-h-[44px] w-full rounded-2xl bg-[var(--accent-primary)] px-4 py-2.5 text-sm font-semibold text-white transition active:scale-95 disabled:opacity-50"
            >
              {t("quick_capture_save_task")}
            </button>
          </form>
        )}

        {/* Quick jumps to Voice & Records (wrapped, zero horizontal scroll) */}
        <div className="mt-4 border-t border-[var(--border-subtle)] pt-3">
          <div className="mb-2 text-xs font-medium text-[var(--text-muted)]">{t("quick_capture_more")}</div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigateTab("voice");
              }}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-semibold"
            >
              <Mic className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              <span>{t("nav_voice")}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigateTab("records");
              }}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-semibold"
            >
              <Archive className="h-3.5 w-3.5 text-emerald-500" />
              <span>{t("nav_records")}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
