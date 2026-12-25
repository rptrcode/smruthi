import { apiDelete, apiGet, apiPost } from "../../core/apiClient.js";

export const habitsApi = {
  listHabits: () => apiGet("/api/habits"),
  createHabit: (name) => apiPost("/api/habits", { name }),
  deleteHabit: (habitId) => apiDelete(`/api/habits/${habitId}`),
  checkIn: (habitId, checkDate) =>
    apiPost(`/api/habits/${habitId}/checkins`, checkDate ? { check_date: checkDate } : {}),
  undoCheckIn: (habitId, checkDate) =>
    apiDelete(`/api/habits/${habitId}/checkins/${encodeURIComponent(checkDate)}`),
};
