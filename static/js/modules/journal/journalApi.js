import { apiDelete, apiGet, apiPost, apiPut, apiUpload } from "../../core/apiClient.js";

export const journalApi = {
  listBooks: () => apiGet("/api/journal/books"),
  listEntries: ({ bookId = "", q = "" } = {}) => {
    const params = new URLSearchParams();
    if (bookId && bookId !== "all") params.set("book_id", bookId);
    if (q) params.set("q", q);
    const qs = params.toString();
    return apiGet(`/api/journal/entries${qs ? `?${qs}` : ""}`);
  },
  createEntry: (payload) => apiPost("/api/journal/entries", payload),
  updateEntry: (entryId, payload) => apiPut(`/api/journal/entries/${entryId}`, payload),
  deleteEntry: (entryId) => apiDelete(`/api/journal/entries/${entryId}`),
  listAttachments: (entryId) =>
    apiGet(`/api/media?entity_type=journal_entry&entity_id=${encodeURIComponent(entryId)}`),
  uploadPhoto: (entryId, file) => {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("entity_type", "journal_entry");
    fd.append("entity_id", entryId);
    return apiUpload("/api/media/upload", fd);
  },
  deleteAttachment: (attachmentId) => apiDelete(`/api/media/${attachmentId}`),
};
