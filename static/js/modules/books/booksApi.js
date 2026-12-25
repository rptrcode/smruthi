import { apiDelete, apiGet, apiPost, apiPut, apiUpload } from "../../core/apiClient.js";

export const booksApi = {
  getSummary: () => apiGet("/api/books/summary"),
  listBooks: ({ status = "", format = "", q = "", lentOnly = false } = {}) => {
    const params = new URLSearchParams();
    if (status && status !== "all") params.set("status", status);
    if (format) params.set("format", format);
    if (q) params.set("q", q);
    if (lentOnly) params.set("lent_only", "true");
    const qs = params.toString();
    return apiGet(`/api/books${qs ? `?${qs}` : ""}`);
  },
  getBook: (bookId) => apiGet(`/api/books/${bookId}`),
  createBook: (payload) => apiPost("/api/books", payload),
  updateBook: (bookId, payload) => apiPut(`/api/books/${bookId}`, payload),
  deleteBook: (bookId) => apiDelete(`/api/books/${bookId}`),
  addNote: (bookId, payload) => apiPost(`/api/books/${bookId}/notes`, payload),
  deleteNote: (bookId, noteId) => apiDelete(`/api/books/${bookId}/notes/${noteId}`),
  listAttachments: (bookId) =>
    apiGet(`/api/media?entity_type=book&entity_id=${encodeURIComponent(bookId)}`),
  uploadPhoto: (bookId, file) => {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("entity_type", "book");
    fd.append("entity_id", bookId);
    return apiUpload("/api/media/upload", fd);
  },
  deleteAttachment: (attachmentId) => apiDelete(`/api/media/${attachmentId}`),
};
