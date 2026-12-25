import { apiGet, apiPost, apiPut } from "../../core/apiClient.js";

export const settingsApi = {
  getSettings: () => apiGet("/api/settings"),
  updateSettings: (payload) => apiPut("/api/settings", payload),
  resetSettings: () => apiPost("/api/settings/reset", {}),
  getBackupStatus: () => apiGet("/api/backups/status"),
};
