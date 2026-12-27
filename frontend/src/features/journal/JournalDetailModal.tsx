import { useEffect, useState } from "react";
import {
  Calendar,
  CheckSquare,
  Clock,
  Edit3,
  ImagePlus,
  MapPin,
  RotateCcw,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { AuthPhoto } from "../../components/AuthPhoto";
import { apiDelete, apiGet, apiPost, apiUpload } from "../../lib/apiClient";
import type { Attachment, JournalBook, JournalEntry } from "../../types/api";

interface JournalDetailModalProps {
  entry: JournalEntry;
  books: JournalBook[];
  onClose: () => void;
  onEdit: (entry: JournalEntry) => void;
  onCreateTask?: (entry: JournalEntry) => void;
  onChanged: () => void;
  showToast: (msg: string) => void;
}

export function JournalDetailModal({
  entry,
  books,
  onClose,
  onEdit,
  onCreateTask,
  onChanged,
  showToast,
}: JournalDetailModalProps) {
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [lightboxId, setLightboxId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const bookName = books.find((b) => b.id === entry.journal_id)?.name || entry.journal_id;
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
      showToast("Photo uploaded");
      await loadAttachments();
      onChanged();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function handleDeleteAttachment(id: string) {
    if (!window.confirm("Remove this photo from the entry?")) return;
    try {
      await apiDelete(`/api/media/${encodeURIComponent(id)}`);
      setAttachments((prev) => prev.filter((a) => a.id !== id));
      showToast("Photo removed");
      onChanged();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Remove failed");
    }
  }

  async function handleTrashOrRestore() {
    try {
      if (isTrashed) {
        await apiPost(`/api/journal/entries/${encodeURIComponent(entry.id)}/restore`, {});
        showToast("Entry restored from Trash");
      } else {
        if (!window.confirm("Move this journal entry to Trash?")) return;
        await apiDelete(`/api/journal/entries/${encodeURIComponent(entry.id)}`);
        showToast("Moved to Trash");
      }
      onChanged();
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Action failed");
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/65 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="surface-card flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-6 py-4">
          <div>
            <span className="inline-flex rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-xs font-semibold text-indigo-600 dark:text-indigo-300">
              {bookName}
            </span>
            <h2 className="mt-1.5 text-xl font-bold leading-snug">{entry.title || "(Untitled Entry)"}</h2>
            <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" />
                {entry.entry_date}
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />
                {entry.time_label}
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
            className="rounded-xl p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 overflow-y-auto px-6 py-5">
          {entry.body && (
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-[var(--text-secondary)]">
              {entry.body}
            </p>
          )}

          {entry.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {entry.tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)]"
                >
                  <Tag className="h-3 w-3 opacity-70" />
                  {tag}
                </span>
              ))}
            </div>
          )}

          {/* Photo Gallery */}
          <div>
            <div className="mb-2.5 flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Photos ({attachments.length})
              </h3>
              {!isTrashed && (
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-semibold hover:bg-[var(--accent-soft)]">
                  <ImagePlus className="h-3.5 w-3.5 text-indigo-500" />
                  <span>{uploading ? "Uploading…" : "Add Photo"}</span>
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
                        aria-label="Remove photo"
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
            <span>{isTrashed ? "Restore Entry" : "Move to Trash"}</span>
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
                  <span>Create Task</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onEdit(entry)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>Edit Entry</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Full-Resolution Photo Lightbox */}
      {lightboxId && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-4"
          onClick={(e) => {
            e.stopPropagation();
            setLightboxId(null);
          }}
        >
          <AuthPhoto
            src={`/api/media/${encodeURIComponent(lightboxId)}/file`}
            alt="Full resolution memory"
            className="max-h-[90vh] max-w-[92vw] rounded-2xl object-contain"
          />
        </div>
      )}
    </div>
  );
}
