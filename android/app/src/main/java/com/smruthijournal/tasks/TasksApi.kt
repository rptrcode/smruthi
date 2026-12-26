package com.smruthijournal.tasks

import com.smruthijournal.core.network.ApiClient
import org.json.JSONArray
import org.json.JSONObject

/** Typed API client for Smruthi's FastAPI tasks, projects, and subtasks endpoints. */
internal class TasksApi(private val client: ApiClient) {

    suspend fun fetchProjects(): List<TaskProject> {
        val arr = client.getJsonArray("/api/task-projects")
        return List(arr.length()) { parseProject(arr.getJSONObject(it)) }
    }

    suspend fun createProject(name: String, color: String = "#38bdf8"): TaskProject {
        val payload = JSONObject().apply {
            put("name", name)
            put("color", color)
        }
        return parseProject(client.postJson("/api/task-projects", payload))
    }

    suspend fun createProjectOutline(
        name: String,
        status: ProjectStatus,
        description: String,
        tasks: List<OutlineTaskDraft>,
        defaultPriority: Int = 4,
    ): Pair<TaskProject, List<TaskItem>> {
        val tasksArr = JSONArray()
        tasks.forEach { draft ->
            if (draft.title.isNotBlank()) {
                tasksArr.put(
                    JSONObject().apply {
                        put("title", draft.title.trim())
                        put("priority", defaultPriority)
                        put("subtasks", JSONArray(draft.subtasks.map { it.trim() }.filter { it.isNotEmpty() }))
                    },
                )
            }
        }
        val payload = JSONObject().apply {
            put("name", name.trim())
            put("status", status.apiValue)
            put("description", description.trim())
            put("tasks", tasksArr)
        }
        val resp = client.postJson("/api/task-projects/outline", payload)
        val project = parseProject(resp.getJSONObject("project"))
        val outTasksArr = resp.optJSONArray("tasks") ?: JSONArray()
        val outTasks = List(outTasksArr.length()) { parseTask(outTasksArr.getJSONObject(it)) }
        return project to outTasks
    }

    suspend fun fetchTasks(includeCompleted: Boolean = true): List<TaskItem> {
        val arr = client.getJsonArray("/api/tasks?include_completed=$includeCompleted")
        return List(arr.length()) { parseTask(arr.getJSONObject(it)) }
    }

    suspend fun createTask(
        title: String,
        description: String,
        dueDate: String?,
        reminderTime: String? = null,
        priority: Int,
        projectId: String?,
        sourceEntryId: String?,
        recurrence: TaskRecurrence,
        subtasks: List<String>,
    ): TaskItem {
        val payload = JSONObject().apply {
            put("title", title)
            put("description", description)
            if (dueDate != null) put("due_date", dueDate)
            if (!reminderTime.isNullOrBlank()) put("reminder_time", reminderTime)
            put("priority", priority)
            if (projectId != null) put("project_id", projectId)
            if (sourceEntryId != null) put("source_entry_id", sourceEntryId)
            put("recurrence", recurrence.apiValue)
            if (subtasks.isNotEmpty()) put("subtasks", JSONArray(subtasks))
        }
        return parseTask(client.postJson("/api/tasks", payload))
    }

    suspend fun updateTaskReminder(taskId: String, reminderTime: String?): TaskItem {
        val payload = JSONObject().apply {
            if (reminderTime.isNullOrBlank()) {
                put("clear_reminder_time", true)
            } else {
                put("reminder_time", reminderTime)
            }
        }
        return parseTask(client.putJson("/api/tasks/$taskId", payload))
    }

    suspend fun toggleTask(taskId: String, forceComplete: Boolean = false): TaskItem {
        val payload = JSONObject().apply { put("force_complete", forceComplete) }
        val resp = client.postJson("/api/tasks/$taskId/toggle", payload)
        return parseTask(resp.getJSONObject("task"))
    }

    suspend fun deleteTask(taskId: String) {
        client.delete("/api/tasks/$taskId")
    }

    suspend fun createSubtask(taskId: String, title: String): SubtaskItem {
        val payload = JSONObject().apply { put("title", title) }
        return parseSubtask(client.postJson("/api/tasks/$taskId/subtasks", payload))
    }

    suspend fun updateSubtask(taskId: String, subtaskId: String, isCompleted: Boolean): SubtaskItem {
        val payload = JSONObject().apply { put("is_completed", isCompleted) }
        return parseSubtask(client.putJson("/api/tasks/$taskId/subtasks/$subtaskId", payload))
    }

    suspend fun deleteSubtask(taskId: String, subtaskId: String) {
        client.delete("/api/tasks/$taskId/subtasks/$subtaskId")
    }

    private fun parseProject(obj: JSONObject): TaskProject = TaskProject(
        id = obj.getString("id"),
        name = obj.getString("name"),
        color = obj.optString("color", "#38bdf8"),
        isFavorite = obj.optBoolean("is_favorite", false),
        sortOrder = obj.optInt("sort_order", 0),
        status = ProjectStatus.fromApi(obj.optString("status", "active")),
        description = obj.optString("description", ""),
        taskCount = obj.optInt("task_count", 0),
    )

    private fun parseSubtask(obj: JSONObject): SubtaskItem = SubtaskItem(
        id = obj.getString("id"),
        taskId = obj.getString("task_id"),
        title = obj.getString("title"),
        isCompleted = obj.optBoolean("is_completed", false),
        position = obj.optInt("position", 0),
    )

    private fun parseTask(obj: JSONObject): TaskItem {
        val subArr = obj.optJSONArray("subtasks") ?: JSONArray()
        val subtasks = List(subArr.length()) { parseSubtask(subArr.getJSONObject(it)) }
        return TaskItem(
            id = obj.getString("id"),
            title = obj.getString("title"),
            description = obj.optString("description", ""),
            dueDate = if (obj.isNull("due_date")) null else obj.optString("due_date"),
            reminderTime = if (obj.isNull("reminder_time")) null else obj.optString("reminder_time").takeIf { it.isNotBlank() },
            priority = obj.optInt("priority", 4),
            projectId = if (obj.isNull("project_id")) null else obj.optString("project_id"),
            sourceEntryId = if (obj.isNull("source_entry_id")) null else obj.optString("source_entry_id"),
            isCompleted = obj.optBoolean("is_completed", false),
            recurrence = TaskRecurrence.fromApi(obj.optString("recurrence", "none")),
            subtasks = subtasks,
        )
    }
}
