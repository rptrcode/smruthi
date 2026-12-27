import { apiDelete, apiGet, apiPost, apiPut, apiUpload, apiFetchBlobUrl } from "../../core/apiClient.js";

export const journalApi = {
  searchCities: (query) => apiGet(`/api/journal/cities?q=${encodeURIComponent(query)}`),
  listBooks: () => apiGet("/api/journal/books"),
  listEntries: ({ bookId = "", q = "", status = "active" } = {}) => {
    const params = new URLSearchParams();
    if (bookId && bookId !== "all") params.set("book_id", bookId);
    if (q) params.set("q", q);
    if (status !== "active") params.set("status", status);
    const qs = params.toString();
    return apiGet(`/api/journal/entries${qs ? `?${qs}` : ""}`);
  },
  getEntry: (entryId) => apiGet(`/api/journal/entries/${encodeURIComponent(entryId)}`),
  createEntry: (payload) => apiPost("/api/journal/entries", payload),
  updateEntry: (entryId, payload) => apiPut(`/api/journal/entries/${entryId}`, payload),
  trashEntry: (entryId) => apiDelete(`/api/journal/entries/${encodeURIComponent(entryId)}`),
  restoreEntry: (entryId) => apiPost(`/api/journal/entries/${encodeURIComponent(entryId)}/restore`),
  listAttachments: (entryId) =>
    apiGet(`/api/media?entity_type=journal_entry&entity_id=${encodeURIComponent(entryId)}`),
  listCalendarPhotos: () => apiGet("/api/media?entity_type=journal_entry&media_type=PHOTO"),
  photoPreview: (attachmentId, size = 128) => apiFetchBlobUrl(`/api/media/${encodeURIComponent(attachmentId)}/thumbnail?size=${size}`),
  uploadPhoto: (entryId, file) => {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("entity_type", "journal_entry");
    fd.append("entity_id", entryId);
    return apiUpload("/api/media/upload", fd);
  },
  deleteAttachment: (attachmentId) => apiDelete(`/api/media/${attachmentId}`),
};
