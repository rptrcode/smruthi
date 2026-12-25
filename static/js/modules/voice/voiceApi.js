import { apiDelete, apiGet, apiPost, apiPut, apiUpload } from "../../core/apiClient.js";

export const voiceApi = {
  listVoiceNotes: () => apiGet("/api/voice-notes"),
  uploadVoiceNote: (file, durationSeconds = null) => {
    const fd = new FormData();
    fd.append("file", file);
    if (durationSeconds !== null) fd.append("duration_seconds", String(durationSeconds));
    return apiUpload("/api/voice-notes", fd);
  },
  updateTranscript: (id, editedTranscript) =>
    apiPut(`/api/voice-notes/${id}`, { edited_transcript: editedTranscript }),
  retry: (id) => apiPost(`/api/voice-notes/${id}/retry`, {}),
  toJournal: (id) => apiPost(`/api/voice-notes/${id}/to-journal`, { journal_id: "daily", tags: ["voice"] }),
  toTask: (id) => apiPost(`/api/voice-notes/${id}/to-task`, { priority: 4 }),
  deleteVoiceNote: (id) => apiDelete(`/api/voice-notes/${id}`),
};
