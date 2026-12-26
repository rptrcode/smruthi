package com.smruthijournal.tasks

import com.smruthijournal.core.network.ApiClient
import org.json.JSONArray
import org.json.JSONObject

/** Typed API client and JSON codec for Smruthi's FastAPI tasks, projects, and subtasks endpoints. */
internal class TasksApi(private val client: ApiClient) {

    suspend fun fetchProjects(): List<TaskProject> {
        val arr = client.getJsonArray("/api/task-projects")
        return List(arr.length()) { parseProject(arr.getJSONObject(it)) }
    }

    suspend fun createProject(name: String, color: String = "#38bdf8", id: String? = null): TaskProject {
        val payload = toProjectCreatePayload(id, name, color)
        return parseProject(client.postJson("/api/task-projects", payload))
    }

    suspend fun createProjectOutline(
        name: String,
        status: ProjectStatus,
        description: String,
        tasks: List<OutlineTaskDraft>,
        defaultPriority: Int = 4,
        projectId: String? = null,
        taskIds: List<String> = emptyList(),
    ): Pair<TaskProject, List<TaskItem>> {
        val payload = toProjectOutlinePayload(projectId, name, status, description, tasks, defaultPriority, taskIds)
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
        id: String? = null,
    ): TaskItem {
        val payload = toTaskCreatePayload(
            id = id,
            title = title,
            description = description,
            dueDate = dueDate,
            reminderTime = reminderTime,
            priority = priority,
            projectId = projectId,
            sourceEntryId = sourceEntryId,
            recurrence = recurrence,
            subtasks = subtasks,
        )
        return parseTask(client.postJson("/api/tasks", payload))
    }

    suspend fun updateTaskReminder(taskId: String, reminderTime: String?): TaskItem {
        val payload = toReminderUpdatePayload(reminderTime)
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

    suspend fun createSubtask(taskId: String, title: String, id: String? = null): SubtaskItem {
        val payload = toSubtaskCreatePayload(id, title)
        return parseSubtask(client.postJson("/api/tasks/$taskId/subtasks", payload))
    }

    suspend fun updateSubtask(taskId: String, subtaskId: String, isCompleted: Boolean): SubtaskItem {
        val payload = JSONObject().apply { put("is_completed", isCompleted) }
        return parseSubtask(client.putJson("/api/tasks/$taskId/subtasks/$subtaskId", payload))
    }

    suspend fun deleteSubtask(taskId: String, subtaskId: String) {
        client.delete("/api/tasks/$taskId/subtasks/$subtaskId")
    }

    companion object {
        fun toProjectCreatePayload(id: String?, name: String, color: String): JSONObject = JSONObject().apply {
            if (!id.isNullOrBlank()) put("id", id)
            put("name", name)
            put("color", color)
        }

        fun toProjectOutlinePayload(
            projectId: String?,
            name: String,
            status: ProjectStatus,
            description: String,
            tasks: List<OutlineTaskDraft>,
            defaultPriority: Int,
            taskIds: List<String>,
        ): JSONObject {
            val tasksArr = JSONArray()
            var idx = 0
            tasks.forEach { draft ->
                if (draft.title.isNotBlank()) {
                    val tid = taskIds.getOrNull(idx)
                    idx++
                    tasksArr.put(
                        JSONObject().apply {
                            if (!tid.isNullOrBlank()) put("id", tid)
                            put("title", draft.title.trim())
                            put("priority", defaultPriority)
                            put("subtasks", JSONArray(draft.subtasks.map { it.trim() }.filter { it.isNotEmpty() }))
                        },
                    )
                }
            }
            return JSONObject().apply {
                if (!projectId.isNullOrBlank()) put("id", projectId)
                put("name", name.trim())
                put("status", status.apiValue)
                put("description", description.trim())
                put("tasks", tasksArr)
            }
        }

        fun toTaskCreatePayload(
            id: String?,
            title: String,
            description: String,
            dueDate: String?,
            reminderTime: String?,
            priority: Int,
            projectId: String?,
            sourceEntryId: String?,
            recurrence: TaskRecurrence,
            subtasks: List<String>,
        ): JSONObject = JSONObject().apply {
            if (!id.isNullOrBlank()) put("id", id)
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

        fun toReminderUpdatePayload(reminderTime: String?): JSONObject = JSONObject().apply {
            if (reminderTime.isNullOrBlank()) {
                put("clear_reminder_time", true)
            } else {
                put("reminder_time", reminderTime)
            }
        }

        fun toSubtaskCreatePayload(id: String?, title: String): JSONObject = JSONObject().apply {
            if (!id.isNullOrBlank()) put("id", id)
            put("title", title)
        }

        fun toProjectJson(project: TaskProject): JSONObject = JSONObject().apply {
            put("id", project.id)
            put("name", project.name)
            put("color", project.color)
            put("is_favorite", project.isFavorite)
            put("sort_order", project.sortOrder)
            put("status", project.status.apiValue)
            put("description", project.description)
            put("task_count", project.taskCount)
        }

        fun toSubtaskJson(sub: SubtaskItem): JSONObject = JSONObject().apply {
            put("id", sub.id)
            put("task_id", sub.taskId)
            put("title", sub.title)
            put("is_completed", sub.isCompleted)
            put("position", sub.position)
        }

        fun toTaskJson(task: TaskItem): JSONObject = JSONObject().apply {
            put("id", task.id)
            put("title", task.title)
            put("description", task.description)
            put("due_date", task.dueDate ?: JSONObject.NULL)
            put("reminder_time", task.reminderTime ?: JSONObject.NULL)
            put("priority", task.priority)
            put("project_id", task.projectId ?: JSONObject.NULL)
            put("source_entry_id", task.sourceEntryId ?: JSONObject.NULL)
            put("is_completed", task.isCompleted)
            put("recurrence", task.recurrence.apiValue)
            val subArr = JSONArray()
            task.subtasks.forEach { subArr.put(toSubtaskJson(it)) }
            put("subtasks", subArr)
        }

        fun parseProject(obj: JSONObject): TaskProject = TaskProject(
            id = obj.getString("id"),
            name = obj.getString("name"),
            color = obj.optString("color", "#38bdf8"),
            isFavorite = obj.optBoolean("is_favorite", false),
            sortOrder = obj.optInt("sort_order", 0),
            status = ProjectStatus.fromApi(obj.optString("status", "active")),
            description = obj.optString("description", ""),
            taskCount = obj.optInt("task_count", 0),
        )

        fun parseSubtask(obj: JSONObject): SubtaskItem = SubtaskItem(
            id = obj.getString("id"),
            taskId = obj.getString("task_id"),
            title = obj.getString("title"),
            isCompleted = obj.optBoolean("is_completed", false),
            position = obj.optInt("position", 0),
        )

        fun parseTask(obj: JSONObject): TaskItem {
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
}
