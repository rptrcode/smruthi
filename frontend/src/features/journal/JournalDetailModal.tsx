import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  Calendar,
  CheckSquare,
  Clock,
  Edit3,
  ImagePlus,
  MapPin,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import { AuthPhoto } from "../../components/AuthPhoto";
import { apiDelete, apiGet, apiPost, apiPut, apiUpload } from "../../lib/apiClient";
import { useI18n } from "../../lib/i18n";
import type { Attachment, JournalBook, JournalEntry, JournalTag } from "../../types/api";
import { journalEntryLocalDate, journalEntryLocalTime } from "../../lib/journalTime";
import { JournalTagChip } from "./JournalTagChip";
import { JournalWeatherBadge } from "./JournalWeatherBadge";
import { MarkdownBody } from "./MarkdownBody";
import { toggleCheckboxLine } from "./markdown";

interface JournalDetailModalProps {
  entry: JournalEntry;
  books: JournalBook[];
  tagDefinitions: JournalTag[];
  onClose: () => void;
  onEdit: (entry: JournalEntry) => void;
  onCreateTask?: (entry: JournalEntry, customTitle?: string) => void;
  onChanged: () => void;
  showToast: (msg: string) => void;
}

export function JournalDetailModal({
  entry,
  books,
  tagDefinitions,
  onClose,
  onEdit,
  onCreateTask,
  onChanged,
  showToast,
}: JournalDetailModalProps) {
  const { t } = useI18n();
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [lightboxId, setLightboxId] = useState<string | null>(null);
  const [bodyText, setBodyText] = useState(entry.body);

  useEffect(() => {
    setBodyText(entry.body);
  }, [entry.id, entry.body]);

  async function handleToggleCheckbox(lineIndex: number) {
    const nextBody = toggleCheckboxLine(bodyText, lineIndex);
    if (nextBody === bodyText) return;
    setBodyText(nextBody);
    try {
      await apiPut(`/api/journal/entries/${encodeURIComponent(entry.id)}`, {
        journal_id: entry.journal_id,
        title: entry.title,
        body: nextBody,
        entry_date: entry.entry_date,
        time_label: entry.time_label,
        ...(entry.entry_at_utc ? { entry_at_utc: entry.entry_at_utc } : {}),
        tags: entry.tags,
        tracker_values: entry.tracker_values.map((tv) => ({ tag_id: tv.tag_id, value: tv.value })),
        location: entry.location ?? null,
      });
      onChanged();
    } catch {
      setBodyText(bodyText);
    }
  }
  const [uploading, setUploading] = useState(false);

  const bookName = books.find((b) => b.id === entry.journal_id)?.name || entry.journal_id;
  const tagsByName = new Map(tagDefinitions.map((tag) => [tag.name.toLocaleLowerCase(), tag]));
  const isTrashed = Boolean(entry.trashed_at_ms);

  async function loadAttachments() {
    try {
      const list = await apiGet<Attachment[]>(
        `/api/media?entity_type=journal_entry&entity_id=${encodeURIComponent(entry.id)}`,
      );
      setAttachments(list);
    } catch {
      setAttachments([]);
    }
  }

  useEffect(() => {
    void loadAttachments();
  }, [entry.id]);

  async function handleUpload(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        const fd = new FormData();
        fd.append("file", file);
        fd.append("entity_type", "journal_entry");
        fd.append("entity_id", entry.id);
        await apiUpload("/api/media/upload", fd);
      }
      showToast(t("journal_photo_uploaded"));
      await loadAttachments();
      onChanged();
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("journal_upload_failed"));
    } finally {
      setUploading(false);
    }
  }

  async function handleDeleteAttachment(id: string) {
    if (!window.confirm(t("journal_remove_photo_confirm"))) return;
    try {
      await apiDelete(`/api/media/${encodeURIComponent(id)}`);
      setAttachments((prev) => prev.filter((a) => a.id !== id));
      showToast(t("journal_photo_removed"));
      onChanged();
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("journal_remove_failed"));
    }
  }

  async function handleTrashOrRestore() {
    try {
      if (isTrashed) {
        await apiPost(`/api/journal/entries/${encodeURIComponent(entry.id)}/restore`, {});
        showToast(t("journal_entry_restored"));
      } else {
        if (!window.confirm(t("journal_move_to_trash_confirm"))) return;
        await apiDelete(`/api/journal/entries/${encodeURIComponent(entry.id)}`);
        showToast(t("journal_moved_to_trash"));
      }
      onChanged();
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("journal_action_failed"));
    }
  }

  return createPortal(
    <div
      className="app-modal-portal motion-backdrop fixed inset-0 z-50 flex items-end justify-center bg-slate-950/65 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="motion-sheet surface-card flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-6 py-4">
          <div>
            <span className="inline-flex rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--accent-primary)]">
              {bookName}
            </span>
            <h2 className="mt-1.5 text-xl font-bold leading-snug">{entry.title || t("search_untitled")}</h2>
            <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" />
                {journalEntryLocalDate(entry)}
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />
                {journalEntryLocalTime(entry)}
              </span>
              {entry.location && (
                <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                  <MapPin className="h-3.5 w-3.5" />
                  {entry.location.place_name}
                  {entry.location.region ? `, ${entry.location.region}` : ""}
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("global_close")}
            className="rounded-xl p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 overflow-y-auto px-6 py-5">
          {bodyText && (
            <MarkdownBody
              body={bodyText}
              onToggleCheckbox={!isTrashed ? (idx) => void handleToggleCheckbox(idx) : undefined}
              onPromoteCheckbox={
                !isTrashed && onCreateTask
                  ? (taskTitle) => {
                      onCreateTask(entry, taskTitle);
                      onClose();
                    }
                  : undefined
              }
            />
          )}

          {entry.weather && <JournalWeatherBadge weather={entry.weather} label={t("journal_weather")} />}

          {entry.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {entry.tags.map((tag) => (
                <JournalTagChip
                  key={tag}
                  name={tag}
                  definition={tagsByName.get(tag.toLocaleLowerCase())}
                />
              ))}
            </div>
          )}

          {(entry.tracker_values || []).length > 0 && (
            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {t("journal_tracker_values")}
              </h3>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {(entry.tracker_values || []).map((tracker) => (
                  <div
                    key={tracker.tag_id}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2"
                  >
                    <div className="truncate text-[11px] font-medium text-[var(--text-muted)]">
                      {tracker.tag_name}
                    </div>
                    <div className="mt-0.5 text-base font-semibold text-[var(--text-primary)]">
                      {tracker.value}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Photo Gallery */}
          <div>
            <div className="mb-2.5 flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {t("journal_photos")} ({attachments.length})
              </h3>
              {!isTrashed && (
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-semibold hover:bg-[var(--accent-soft)]">
                  <ImagePlus className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                  <span>{uploading ? t("global_uploading") : t("journal_add_photo")}</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={uploading}
                    onChange={(e) => handleUpload(e.target.files)}
                    className="hidden"
                  />
                </label>
              )}
            </div>

            {attachments.length > 0 && (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {attachments.map((att) => (
                  <div
                    key={att.id}
                    className="group relative aspect-square overflow-hidden rounded-2xl border border-[var(--border-subtle)]"
                  >
                    <AuthPhoto
                      src={`/api/media/${encodeURIComponent(att.id)}/thumbnail?size=256`}
                      alt={att.original_filename}
                      onClick={() => setLightboxId(att.id)}
                      className="h-full w-full cursor-pointer object-cover transition duration-300 group-hover:scale-105"
                    />
                    {!isTrashed && (
                      <button
                        type="button"
                        onClick={() => handleDeleteAttachment(att.id)}
                        aria-label={t("journal_remove_photo")}
                        className="absolute right-2 top-2 rounded-lg bg-slate-950/70 p-1.5 text-white opacity-0 transition group-hover:opacity-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-[var(--border-subtle)] px-6 py-3.5">
          <button
            type="button"
            onClick={handleTrashOrRestore}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              isTrashed
                ? "bg-emerald-600 text-white hover:bg-emerald-500"
                : "text-red-500 hover:bg-red-500/10"
            }`}
          >
            {isTrashed ? <RotateCcw className="h-3.5 w-3.5" /> : <Trash2 className="h-3.5 w-3.5" />}
            <span>{isTrashed ? t("journal_restore_entry") : t("journal_move_to_trash")}</span>
          </button>

          {!isTrashed && (
            <div className="flex items-center gap-2">
              {onCreateTask && (
                <button
                  type="button"
                  onClick={() => {
                    onCreateTask(entry);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] px-3.5 py-2 text-xs font-semibold hover:bg-[var(--bg-subtle)]"
                >
                  <CheckSquare className="h-3.5 w-3.5 text-sky-500" />
                  <span>{t("journal_create_task")}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onEdit(entry)}
                className="btn-accent inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>{t("journal_edit_action")}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Full-Resolution Photo Lightbox */}
      {lightboxId && (
        <div
          className="motion-backdrop fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-4"
          onClick={(e) => {
            e.stopPropagation();
            setLightboxId(null);
          }}
        >
          <AuthPhoto
            src={`/api/media/${encodeURIComponent(lightboxId)}/file`}
            alt={t("journal_full_resolution_photo")}
            className="motion-dialog max-h-[90vh] max-w-[92vw] rounded-2xl object-contain"
          />
        </div>
      )}
    </div>,
    document.body,
  );
}
