import { apiDelete, apiGet, apiPost, apiPut, apiUpload } from "../../core/apiClient.js";

export const recordsApi = {
  getSummary: (expiringWithinDays = 30) =>
    apiGet(`/api/records/summary?expiring_within_days=${expiringWithinDays}`),
  listRecords: ({ recordType = "", status = "", q = "", expiringWithinDays = null } = {}) => {
    const params = new URLSearchParams();
    if (recordType && recordType !== "all") params.set("record_type", recordType);
    if (status) params.set("status", status);
    if (q) params.set("q", q);
    if (expiringWithinDays !== null) params.set("expiring_within_days", String(expiringWithinDays));
    const qs = params.toString();
    return apiGet(`/api/records${qs ? `?${qs}` : ""}`);
  },
  createRecord: (payload) => apiPost("/api/records", payload),
  updateRecord: (recordId, payload) => apiPut(`/api/records/${recordId}`, payload),
  deleteRecord: (recordId) => apiDelete(`/api/records/${recordId}`),
  listAttachments: (recordId) =>
    apiGet(`/api/media?entity_type=record&entity_id=${encodeURIComponent(recordId)}`),
  uploadPhoto: (recordId, file) => {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("entity_type", "record");
    fd.append("entity_id", recordId);
    return apiUpload("/api/media/upload", fd);
  },
  deleteAttachment: (attachmentId) => apiDelete(`/api/media/${attachmentId}`),
};
