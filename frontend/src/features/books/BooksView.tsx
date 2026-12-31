import { FormEvent, useCallback, useEffect, useState } from "react";
import {
  Bookmark,
  BookOpen,
  CheckCircle2,
  Edit3,
  Heart,
  ImagePlus,
  Library,
  PauseCircle,
  Plus,
  Quote,
  Star,
  Trash2,
  UserCheck,
  X,
  XCircle,
} from "lucide-react";
import { AuthPhoto } from "../../components/AuthPhoto";
import { FanOutControls, TopBarAction } from "../../components/FanOutContext";
import { IconTile } from "../../components/IconTile";
import { SubtopicStrip } from "../../components/SubtopicStrip";
import { apiDelete, apiGet, apiPost, apiPut, apiUpload } from "../../lib/apiClient";
import { useI18n, type MessageKey } from "../../lib/i18n";
import type {
  Attachment,
  BookFormat,
  BookItem,
  BookNoteType,
  BooksSummary,
  BookStatus,
} from "../../types/api";

interface BooksViewProps {
  openBookId?: string | null;
  onClearOpenBookId?: () => void;
  showToast: (msg: string) => void;
}

const SHELVES: { id: string; label: string }[] = [
  { id: "all", label: "All Books" },
  { id: "reading", label: "Reading" },
  { id: "to_read", label: "To Read" },
  { id: "finished", label: "Finished" },
  { id: "wishlist", label: "Wishlist" },
  { id: "paused", label: "Paused" },
  { id: "dnf", label: "DNF" },
  { id: "lent", label: "Lent Out" },
];

export function BooksView({ openBookId, onClearOpenBookId, showToast }: BooksViewProps) {
  const { t } = useI18n();
  const [summary, setSummary] = useState<BooksSummary | null>(null);
  const [books, setBooks] = useState<BookItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [shelf, setShelf] = useState("all");
  const [detailBook, setDetailBook] = useState<BookItem | null>(null);
  const [detailPhotos, setDetailPhotos] = useState<Attachment[]>([]);
  const [editingBook, setEditingBook] = useState<BookItem | null | undefined>(undefined);

  // Note draft
  const [noteType, setNoteType] = useState<BookNoteType>("quote");
  const [notePage, setNotePage] = useState("");
  const [noteChapter, setNoteChapter] = useState("");
  const [noteContent, setNoteContent] = useState("");

  // Book editor fields
  const [fTitle, setFTitle] = useState("");
  const [fAuthor, setFAuthor] = useState("");
  const [fFormat, setFFormat] = useState<BookFormat>("physical");
  const [fStatus, setFStatus] = useState<BookStatus>("reading");
  const [fLanguage, setFLanguage] = useState("English");
  const [fTotalPages, setFTotalPages] = useState("");
  const [fCurrentPage, setFCurrentPage] = useState("0");
  const [fRating, setFRating] = useState("");
  const [fLentTo, setFLentTo] = useState("");
  const [fShelfLoc, setFShelfLoc] = useState("");
  const [fReview, setFReview] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (shelf === "lent") params.set("lent_only", "true");
      else if (shelf !== "all") params.set("status", shelf);
      const qs = params.toString();

      const [sum, list] = await Promise.all([
        apiGet<BooksSummary>("/api/books/summary"),
        apiGet<BookItem[]>(`/api/books${qs ? `?${qs}` : ""}`),
      ]);
      setSummary(sum);
      setBooks(list);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load books");
    } finally {
      setLoading(false);
    }
  }, [shelf, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openBookDetail = useCallback(async (bookId: string) => {
    try {
      const [full, photos] = await Promise.all([
        apiGet<BookItem>(`/api/books/${encodeURIComponent(bookId)}`),
        apiGet<Attachment[]>(`/api/media?entity_type=book&entity_id=${encodeURIComponent(bookId)}`).catch(() => []),
      ]);
      setDetailBook(full);
      setDetailPhotos(photos);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load book");
    }
  }, [showToast]);

  useEffect(() => {
    if (!openBookId) return;
    void openBookDetail(openBookId).then(() => onClearOpenBookId?.());
  }, [openBookId, openBookDetail, onClearOpenBookId]);

  function openEditor(book: BookItem | null) {
    setEditingBook(book);
    setFTitle(book?.title || "");
    setFAuthor(book?.author || "");
    setFFormat(book?.format || "physical");
    setFStatus(book?.status || "to_read");
    setFLanguage(book?.language || "English");
    setFTotalPages(book?.total_pages ? String(book.total_pages) : "");
    setFCurrentPage(String(book?.current_page ?? 0));
    setFRating(book?.rating ? String(book.rating) : "");
    setFLentTo(book?.lent_to || "");
    setFShelfLoc(book?.shelf_location || "");
    setFReview(book?.review || "");
  }

  async function handleSaveBook(ev: FormEvent) {
    ev.preventDefault();
    if (!fTitle.trim()) return;
    const payload = {
      title: fTitle.trim(),
      author: fAuthor.trim(),
      format: fFormat,
      status: fStatus,
      language: fLanguage.trim() || "English",
      total_pages: fTotalPages ? Number(fTotalPages) : null,
      current_page: Number(fCurrentPage || 0),
      rating: fRating ? Number(fRating) : null,
      lent_to: fLentTo.trim(),
      shelf_location: fShelfLoc.trim(),
      review: fReview.trim(),
    };
    try {
      if (editingBook) {
        await apiPut(`/api/books/${encodeURIComponent(editingBook.id)}`, payload);
        showToast(t("books_book_updated"));
      } else {
        await apiPost("/api/books", payload);
        showToast(t("books_book_added"));
      }
      setEditingBook(undefined);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Save failed");
    }
  }

  async function handleQuickBump(book: BookItem, delta: number) {
    const next = Math.max(0, book.total_pages ? Math.min(book.total_pages, book.current_page + delta) : book.current_page + delta);
    try {
      const updated = await apiPut<BookItem>(`/api/books/${encodeURIComponent(book.id)}`, {
        current_page: next,
        status: book.total_pages && next >= book.total_pages ? "finished" : book.status,
      });
      setBooks((prev) => prev.map((b) => (b.id === book.id ? updated : b)));
      if (detailBook?.id === book.id) setDetailBook(updated);
      showToast(t("books_progress_updated").replace("{page}", String(next)));
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Progress update failed");
    }
  }

  async function handleAddNote(ev: FormEvent) {
    ev.preventDefault();
    if (!detailBook || !noteContent.trim()) return;
    try {
      await apiPost(`/api/books/${encodeURIComponent(detailBook.id)}/notes`, {
        note_type: noteType,
        page_number: notePage ? Number(notePage) : null,
        chapter: noteChapter.trim(),
        content: noteContent.trim(),
      });
      setNoteContent("");
      setNotePage("");
      setNoteChapter("");
      showToast(t("books_highlight_saved"));
      await openBookDetail(detailBook.id);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to save note");
    }
  }

  async function handleDeleteNote(bookId: string, noteId: string) {
    try {
      await apiDelete(`/api/books/${encodeURIComponent(bookId)}/notes/${encodeURIComponent(noteId)}`);
      await openBookDetail(bookId);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Delete failed");
    }
  }

  async function handleDeleteBook(book: BookItem) {
    if (!window.confirm(t("books_delete_confirm").replace("{title}", book.title))) return;
    try {
      await apiDelete(`/api/books/${encodeURIComponent(book.id)}`);
      setDetailBook(null);
      showToast(t("books_book_deleted"));
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Delete failed");
    }
  }

  async function handleUploadPhoto(bookId: string, files: FileList | null) {
    if (!files || files.length === 0) return;
    try {
      for (const file of Array.from(files)) {
        const fd = new FormData();
        fd.append("file", file);
        fd.append("entity_type", "book");
        fd.append("entity_id", bookId);
        await apiUpload("/api/media/upload", fd);
      }
      await openBookDetail(bookId);
      showToast(t("books_photo_added"));
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Upload failed");
    }
  }

  const shelfLabel = (id: string): string => {
    const map: Record<string, MessageKey> = {
      all: "books_shelf_all",
      reading: "books_shelf_reading",
      to_read: "books_shelf_to_read",
      finished: "books_shelf_finished",
      wishlist: "books_shelf_wishlist",
      paused: "books_shelf_paused",
      dnf: "books_shelf_dnf",
      lent: "books_stat_lent",
    };
    return map[id] ? t(map[id]) : id;
  };

  const shelfMeta: Record<string, { icon: typeof Library; count?: number }> = {
    all: { icon: Library, count: summary?.total },
    reading: { icon: BookOpen, count: summary?.by_status?.reading },
    to_read: { icon: Bookmark, count: summary?.by_status?.to_read },
    finished: { icon: CheckCircle2, count: summary?.by_status?.finished },
    wishlist: { icon: Heart, count: summary?.by_status?.wishlist },
    paused: { icon: PauseCircle, count: summary?.by_status?.paused },
    dnf: { icon: XCircle, count: summary?.by_status?.dnf },
    lent: { icon: UserCheck, count: summary?.lent_out },
  };

  return (
    <div className="space-y-3.5 sm:space-y-5">
      <TopBarAction>
        <IconTile
          icon={Plus}
          label={t("books_new")}
          tone="accent"
          showLabel={false}
          className="!h-10 !w-10"
          onClick={() => {
            openEditor(null);
          }}
        />
      </TopBarAction>

      <FanOutControls>
        <SubtopicStrip label={t("nav_books")}>
          {SHELVES.map((s) => {
            const meta = shelfMeta[s.id] ?? { icon: BookOpen };
            return (
              <IconTile
                key={s.id}
                icon={meta.icon}
                label={shelfLabel(s.id)}
                size="sm"
                active={shelf === s.id}
                badge={meta.count}
                onClick={() => {
                  setShelf(s.id);
                }}
              />
            );
          })}
        </SubtopicStrip>
      </FanOutControls>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="surface-card h-44 animate-pulse rounded-3xl" />
          ))}
        </div>
      ) : books.length === 0 ? (
        <div className="surface-card flex flex-col items-center justify-center rounded-3xl px-6 py-16 text-center">
          <BookOpen className="h-10 w-10 text-[var(--accent-primary)]" />
          <h2 className="mt-3 text-lg font-semibold">{t("books_empty_title")}</h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">{t("books_empty_subtitle")}</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {books.map((book) => (
            <article
              key={book.id}
              onClick={() => void openBookDetail(book.id)}
              className="surface-card group flex cursor-pointer flex-col justify-between rounded-3xl p-5 transition hover:-translate-y-0.5 hover:border-[var(--accent-primary)]"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 font-semibold capitalize text-[var(--accent-primary)]">
                    {shelfLabel(book.status)}
                  </span>
                  {book.rating && (
                    <span className="inline-flex items-center gap-0.5 font-semibold text-amber-500">
                      <Star className="h-3.5 w-3.5 fill-current" />
                      {book.rating}
                    </span>
                  )}
                </div>
                <h3 className="mt-2.5 text-base font-bold leading-snug group-hover:text-[var(--accent-primary)]">{book.title}</h3>
                {book.author && <p className="mt-0.5 text-xs text-[var(--text-muted)]">{book.author}</p>}
                {book.lent_to && (
                  <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                    <UserCheck className="h-3 w-3" />
                    {t("books_lent_to_label").replace("{name}", book.lent_to)}
                  </div>
                )}
              </div>

              <div className="mt-4">
                <div className="mb-1 flex items-center justify-between text-xs text-[var(--text-muted)]">
                  <span>
                    {book.current_page}
                    {book.total_pages ? ` / ${book.total_pages} ${t("books_pages_short")}` : t("books_pages_short")}
                  </span>
                  <span className="font-semibold text-[var(--text-primary)]">{book.progress_percent}%</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                  <div
                    className="h-full rounded-full bg-[var(--accent-primary)]"
                    style={{ width: `${Math.min(100, book.progress_percent)}%` }}
                  />
                </div>
                {book.status === "reading" && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleQuickBump(book, 10);
                    }}
                    className="mt-3 w-full rounded-xl bg-[var(--bg-subtle)] py-1.5 text-xs font-semibold hover:bg-[var(--accent-soft)] hover:text-[var(--accent-primary)]"
                  >
                    +10 {t("books_pages_short")}
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Book Detail Modal */}
      {detailBook && (
        <div
          className="motion-backdrop fixed inset-0 z-50 flex items-end justify-center bg-slate-950/65 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setDetailBook(null)}
        >
          <div
            className="motion-sheet surface-card flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-[var(--border-subtle)] px-6 py-4">
              <div>
                <h2 className="text-xl font-bold">{detailBook.title}</h2>
                <p className="text-sm text-[var(--text-muted)]">
                  {detailBook.author || t("books_unknown_author")} · {t(detailBook.format === "physical" ? "books_media_physical" : detailBook.format === "ebook" ? "books_media_ebook" : "books_media_audiobook")} · {detailBook.language}
                </p>
              </div>
              <button type="button" onClick={() => setDetailBook(null)} aria-label={t("global_close")} className="rounded-xl p-1.5 hover:bg-[var(--bg-subtle)]">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-5 overflow-y-auto px-6 py-5">
              <div className="flex items-center justify-between gap-4 rounded-2xl bg-[var(--bg-subtle)] p-4">
                <div>
                  <div className="text-xs text-[var(--text-muted)]">{t("books_progress")}</div>
                  <div className="text-lg font-bold">
                    {detailBook.current_page}
                    {detailBook.total_pages ? ` / ${detailBook.total_pages} ${t("books_page_count")}` : ` ${t("books_page_count")}`} ({detailBook.progress_percent}%)
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleQuickBump(detailBook, 10)}
                  className="btn-accent rounded-xl px-3.5 py-2 text-xs font-semibold"
                >
                  +10 {t("books_pages_short")}
                </button>
              </div>

              {detailBook.review && <p className="selectable-content whitespace-pre-wrap text-sm text-[var(--text-secondary)]">{detailBook.review}</p>}

              {/* Quotes & Notes */}
              <div>
                <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <Quote className="h-3.5 w-3.5 text-violet-500" />
                  {t("books_notes_title")} ({detailBook.notes.length})
                </h3>
                <form onSubmit={handleAddNote} className="mb-3 space-y-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-3.5">
                  <div className="grid grid-cols-3 gap-2">
                    <select value={noteType} onChange={(e) => setNoteType(e.target.value as BookNoteType)} className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs">
                      <option value="quote">{t("books_note_quote")}</option>
                      <option value="note">{t("books_note_note")}</option>
                      <option value="summary">{t("books_note_summary")}</option>
                    </select>
                    <input type="number" value={notePage} onChange={(e) => setNotePage(e.target.value)} placeholder={t("books_page_number")} className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs" />
                    <input type="text" value={noteChapter} onChange={(e) => setNoteChapter(e.target.value)} placeholder={t("books_chapter")} className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs" />
                  </div>
                  <textarea rows={2} value={noteContent} onChange={(e) => setNoteContent(e.target.value)} placeholder={t("books_note_placeholder")} required className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs outline-none" />
                  <div className="flex justify-end">
                    <button type="submit" className="btn-accent rounded-xl px-3.5 py-1.5 text-xs font-semibold">{t("books_save_note")}</button>
                  </div>
                </form>

                <div className="space-y-2">
                  {detailBook.notes.map((n) => (
                    <div key={n.id} className="rounded-2xl border border-[var(--border-subtle)] p-3.5 text-sm">
                      <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                        <span className="font-semibold uppercase">
                          {n.note_type}
                          {n.page_number ? ` · p.${n.page_number}` : ""}
                          {n.chapter ? ` · ${n.chapter}` : ""}
                        </span>
                        <button type="button" onClick={() => void handleDeleteNote(detailBook.id, n.id)} className="text-red-500 hover:underline">
                          {t("books_note_delete")}
                        </button>
                      </div>
                      <p className="selectable-content mt-1.5 whitespace-pre-wrap text-[var(--text-secondary)]">{n.content}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Cover / Page Photos */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">{t("books_cover_page_photos")} ({detailPhotos.length})</h3>
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-semibold">
                    <ImagePlus className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                    <span>{t("books_upload")}</span>
                    <input type="file" accept="image/*" multiple onChange={(e) => handleUploadPhoto(detailBook.id, e.target.files)} className="hidden" />
                  </label>
                </div>
                {detailPhotos.length > 0 && (
                  <div className="grid grid-cols-3 gap-2">
                    {detailPhotos.map((p) => (
                      <AuthPhoto
                        key={p.id}
                        src={`/api/media/${encodeURIComponent(p.id)}/thumbnail?size=256`}
                        alt={p.original_filename}
                        className="aspect-square w-full rounded-2xl object-cover"
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-[var(--border-subtle)] px-6 py-3.5">
              <button type="button" onClick={() => handleDeleteBook(detailBook)} className="inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold text-red-500 hover:bg-red-500/10">
                <Trash2 className="h-3.5 w-3.5" />
                {t("books_delete")}
              </button>
              <button
                type="button"
                onClick={() => {
                  const b = detailBook;
                  setDetailBook(null);
                  openEditor(b);
                }}
                className="btn-accent inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
              >
                <Edit3 className="h-3.5 w-3.5" />
                {t("books_edit")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Book Editor Modal */}
      {editingBook !== undefined && (
        <div
          className="motion-backdrop fixed inset-0 z-50 flex items-end justify-center bg-slate-950/65 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setEditingBook(undefined)}
        >
          <div
            className="motion-sheet surface-card flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-6 py-4">
              <h2 className="text-lg font-bold">{editingBook ? t("books_edit_title") : t("books_add_title")}</h2>
              <button type="button" onClick={() => setEditingBook(undefined)} aria-label={t("global_close")} className="rounded-xl p-1.5 hover:bg-[var(--bg-subtle)]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveBook} className="space-y-3 overflow-y-auto px-6 py-5">
              <input type="text" value={fTitle} onChange={(e) => setFTitle(e.target.value)} placeholder={t("books_title_placeholder")} required className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 py-2.5 text-sm font-semibold" />
              <input type="text" value={fAuthor} onChange={(e) => setFAuthor(e.target.value)} placeholder={t("books_author_placeholder")} className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3.5 py-2 text-sm" />
              <div className="grid grid-cols-2 gap-3">
                <select value={fStatus} onChange={(e) => setFStatus(e.target.value as BookStatus)} className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2 text-sm">
                  <option value="reading">{t("books_shelf_reading")}</option>
                  <option value="to_read">{t("books_shelf_to_read")}</option>
                  <option value="finished">{t("books_shelf_finished")}</option>
                  <option value="wishlist">{t("books_shelf_wishlist")}</option>
                  <option value="paused">{t("books_shelf_paused")}</option>
                  <option value="dnf">{t("books_shelf_dnf")}</option>
                </select>
                <select value={fFormat} onChange={(e) => setFFormat(e.target.value as BookFormat)} className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2 text-sm">
                  <option value="physical">{t("books_media_physical")}</option>
                  <option value="ebook">{t("books_media_ebook")}</option>
                  <option value="audiobook">{t("books_media_audiobook")}</option>
                </select>
                <input type="number" value={fCurrentPage} onChange={(e) => setFCurrentPage(e.target.value)} placeholder={t("books_current_page")} className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2 text-sm" />
                <input type="number" value={fTotalPages} onChange={(e) => setFTotalPages(e.target.value)} placeholder={t("books_total_pages")} className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2 text-sm" />
                <input type="text" value={fLanguage} onChange={(e) => setFLanguage(e.target.value)} placeholder={t("books_language")} className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2 text-sm" />
                <input type="number" min={1} max={5} value={fRating} onChange={(e) => setFRating(e.target.value)} placeholder={t("books_rating")} className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2 text-sm" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input type="text" value={fLentTo} onChange={(e) => setFLentTo(e.target.value)} placeholder={t("books_lent_to")} className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2 text-sm" />
                <input type="text" value={fShelfLoc} onChange={(e) => setFShelfLoc(e.target.value)} placeholder={t("books_shelf_location")} className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2 text-sm" />
              </div>
              <textarea rows={3} value={fReview} onChange={(e) => setFReview(e.target.value)} placeholder={t("books_review_placeholder")} className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 py-2 text-sm" />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditingBook(undefined)} className="rounded-xl border border-[var(--border-strong)] px-4 py-2 text-sm">{t("books_cancel")}</button>
                <button type="submit" className="btn-accent rounded-xl px-5 py-2 text-sm font-semibold">{t("books_save_book")}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
