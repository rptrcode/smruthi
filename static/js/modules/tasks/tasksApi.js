import { apiDelete, apiGet, apiPost, apiPut, apiUpload } from "../../core/apiClient.js";

export const tasksApi = {
  listProjects: () => apiGet("/api/task-projects"),
  createProject: (payload) => apiPost("/api/task-projects", payload),
  createProjectOutline: (payload) => apiPost("/api/task-projects/outline", payload),
  updateProject: (projectId, payload) => apiPut(`/api/task-projects/${projectId}`, payload),
  deleteProject: (projectId) => apiDelete(`/api/task-projects/${projectId}`),
  listTasks: ({ includeCompleted = true } = {}) =>
    apiGet(`/api/tasks?include_completed=${includeCompleted}`),
  createTask: (payload) => apiPost("/api/tasks", payload),
  toggleTask: (taskId, forceComplete = false) =>
    apiPost(`/api/tasks/${taskId}/toggle`, { force_complete: forceComplete }),
  moveTask: (taskId, payload) => apiPost(`/api/tasks/${taskId}/move`, payload),
  deleteTask: (taskId) => apiDelete(`/api/tasks/${taskId}`),
  addSubtask: (taskId, title) => apiPost(`/api/tasks/${taskId}/subtasks`, { title }),
  updateSubtask: (taskId, subtaskId, payload) =>
    apiPut(`/api/tasks/${taskId}/subtasks/${subtaskId}`, payload),
  deleteSubtask: (taskId, subtaskId) =>
    apiDelete(`/api/tasks/${taskId}/subtasks/${subtaskId}`),
  listAttachments: (taskId) =>
    apiGet(`/api/media?entity_type=task&entity_id=${encodeURIComponent(taskId)}`),
  uploadPhoto: (taskId, file) => {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("entity_type", "task");
    fd.append("entity_id", taskId);
    return apiUpload("/api/media/upload", fd);
  },
};
