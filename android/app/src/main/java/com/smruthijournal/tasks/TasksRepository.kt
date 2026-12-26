package com.smruthijournal.tasks

import com.smruthijournal.core.offline.CacheKeys
import com.smruthijournal.core.offline.CacheStore
import com.smruthijournal.core.offline.OutboxStore
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

internal interface TasksRepository {
    val projects: StateFlow<List<TaskProject>>
    val tasks: StateFlow<List<TaskItem>>

    suspend fun refresh()
    suspend fun createProject(name: String, color: String = "#38bdf8"): TaskProject
    suspend fun createProjectOutline(
        name: String,
        status: ProjectStatus,
        description: String,
        tasks: List<OutlineTaskDraft>,
        defaultPriority: Int = 4,
    ): TaskProject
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
    ): TaskItem

    suspend fun updateTaskReminder(taskId: String, reminderTime: String?)
    suspend fun toggleTask(taskId: String)
    suspend fun deleteTask(taskId: String)
    suspend fun addSubtask(taskId: String, title: String)
    suspend fun toggleSubtask(taskId: String, subtaskId: String, isCompleted: Boolean)
    suspend fun deleteSubtask(taskId: String, subtaskId: String)
}

internal class InMemoryTasksRepository : TasksRepository {
    private val _projects = MutableStateFlow<List<TaskProject>>(emptyList())
    private val _tasks = MutableStateFlow<List<TaskItem>>(emptyList())

    override val projects: StateFlow<List<TaskProject>> = _projects.asStateFlow()
    override val tasks: StateFlow<List<TaskItem>> = _tasks.asStateFlow()

    override suspend fun refresh() = Unit

    override suspend fun createProject(name: String, color: String): TaskProject {
        val project = TaskProject(
            id = "proj-${UUID.randomUUID().toString().replace("-", "").take(10)}",
            name = name.trim(),
            color = color,
            sortOrder = _projects.value.size,
        )
        _projects.update { it + project }
        return project
    }

    override suspend fun createProjectOutline(
        name: String,
        status: ProjectStatus,
        description: String,
        tasks: List<OutlineTaskDraft>,
        defaultPriority: Int,
    ): TaskProject {
        val project = TaskProject(
            id = "proj-${UUID.randomUUID().toString().replace("-", "").take(10)}",
            name = name.trim(),
            status = status,
            description = description.trim(),
            sortOrder = _projects.value.size,
            taskCount = tasks.count { it.title.isNotBlank() },
        )
        _projects.update { it + project }
        tasks.filter { it.title.isNotBlank() }.forEach { draft ->
            createTask(
                title = draft.title,
                description = "",
                dueDate = null,
                reminderTime = null,
                priority = defaultPriority,
                projectId = project.id,
                sourceEntryId = null,
                recurrence = TaskRecurrence.NONE,
                subtasks = draft.subtasks,
            )
        }
        return project
    }

    override suspend fun createTask(
        title: String,
        description: String,
        dueDate: String?,
        reminderTime: String?,
        priority: Int,
        projectId: String?,
        sourceEntryId: String?,
        recurrence: TaskRecurrence,
        subtasks: List<String>,
    ): TaskItem {
        val id = "task-${UUID.randomUUID().toString().replace("-", "").take(10)}"
        val subItems = subtasks.mapNotNull { it.trim().takeIf(String::isNotEmpty) }
            .mapIndexed { idx, sub ->
                SubtaskItem(
                    id = "sub-${UUID.randomUUID().toString().replace("-", "").take(10)}",
                    taskId = id,
                    title = sub,
                    position = idx,
                )
            }
        val task = TaskItem(
            id = id,
            title = title.trim(),
            description = description.trim(),
            dueDate = dueDate,
            reminderTime = reminderTime?.takeIf { it.isNotBlank() },
            priority = priority,
            projectId = projectId,
            sourceEntryId = sourceEntryId,
            recurrence = recurrence,
            subtasks = subItems,
        )
        _tasks.update { listOf(task) + it }
        return task
    }

    override suspend fun updateTaskReminder(taskId: String, reminderTime: String?) {
        val clean = reminderTime?.takeIf { it.isNotBlank() }
        _tasks.update { list ->
            list.map { t -> if (t.id == taskId) t.copy(reminderTime = clean) else t }
        }
    }

    override suspend fun toggleTask(taskId: String) {
        _tasks.update { list ->
            list.map { t -> if (t.id == taskId) t.copy(isCompleted = !t.isCompleted) else t }
        }
    }

    override suspend fun deleteTask(taskId: String) {
        _tasks.update { list -> list.filterNot { it.id == taskId } }
    }

    override suspend fun addSubtask(taskId: String, title: String) {
        val cleaned = title.trim()
        if (cleaned.isEmpty()) return
        _tasks.update { list ->
            list.map { t ->
                if (t.id != taskId) t
                else t.copy(
                    subtasks = t.subtasks + SubtaskItem(
                        id = "sub-${UUID.randomUUID().toString().replace("-", "").take(10)}",
                        taskId = taskId,
                        title = cleaned,
                        position = t.subtasks.size,
                    ),
                )
            }
        }
    }

    override suspend fun toggleSubtask(taskId: String, subtaskId: String, isCompleted: Boolean) {
        _tasks.update { list ->
            list.map { t ->
                if (t.id != taskId) t
                else t.copy(
                    subtasks = t.subtasks.map { s ->
                        if (s.id == subtaskId) s.copy(isCompleted = isCompleted) else s
                    },
                )
            }
        }
    }

    override suspend fun deleteSubtask(taskId: String, subtaskId: String) {
        _tasks.update { list ->
            list.map { t ->
                if (t.id != taskId) t
                else t.copy(subtasks = t.subtasks.filterNot { it.id == subtaskId })
            }
        }
    }
}

/** Offline-first FastAPI-backed tasks repository using SQLite cache + FIFO outbox. */
internal class RemoteTasksRepository(
    private val api: TasksApi,
    private val cache: CacheStore? = null,
    private val outbox: OutboxStore? = null,
    private val onLocalMutation: () -> Unit = {},
) : TasksRepository {
    private val _projects = MutableStateFlow(loadCachedProjects())
    private val _tasks = MutableStateFlow(loadCachedTasks())

    override val projects: StateFlow<List<TaskProject>> = _projects.asStateFlow()
    override val tasks: StateFlow<List<TaskItem>> = _tasks.asStateFlow()

    private fun loadCachedProjects(): List<TaskProject> {
        val raw = cache?.read(CacheKeys.TASK_PROJECTS) ?: return emptyList()
        return runCatching {
            val arr = JSONArray(raw)
            List(arr.length()) { TasksApi.parseProject(arr.getJSONObject(it)) }
        }.getOrDefault(emptyList())
    }

    private fun loadCachedTasks(): List<TaskItem> {
        val raw = cache?.read(CacheKeys.TASKS) ?: return emptyList()
        return runCatching {
            val arr = JSONArray(raw)
            List(arr.length()) { TasksApi.parseTask(arr.getJSONObject(it)) }
        }.getOrDefault(emptyList())
    }

    private fun persistProjects(list: List<TaskProject>) {
        val arr = JSONArray()
        list.forEach { arr.put(TasksApi.toProjectJson(it)) }
        cache?.write(CacheKeys.TASK_PROJECTS, arr.toString())
    }

    private fun persistTasks(list: List<TaskItem>) {
        val arr = JSONArray()
        list.forEach { arr.put(TasksApi.toTaskJson(it)) }
        cache?.write(CacheKeys.TASKS, arr.toString())
    }

    override suspend fun refresh() {
        if ((outbox?.count() ?: 0) > 0) return
        runCatching {
            val projects = api.fetchProjects()
            val tasks = api.fetchTasks(includeCompleted = true)
            _projects.value = projects
            _tasks.value = tasks
            withContext(Dispatchers.IO) {
                persistProjects(projects)
                persistTasks(tasks)
            }
        }
    }

    override suspend fun createProject(name: String, color: String): TaskProject {
        val cleaned = name.trim()
        val project = TaskProject(
            id = "proj-${UUID.randomUUID().toString().replace("-", "").take(10)}",
            name = cleaned,
            color = color,
            sortOrder = _projects.value.size,
        )
        _projects.update { it + project }
        withContext(Dispatchers.IO) {
            persistProjects(_projects.value)
            outbox?.enqueue(
                method = "POST",
                path = "/api/task-projects",
                bodyJson = TasksApi.toProjectCreatePayload(project.id, cleaned, color).toString(),
            )
        }
        if (outbox != null) {
            onLocalMutation()
        } else {
            runCatching { api.createProject(cleaned, color, project.id) }
        }
        return project
    }

    override suspend fun createProjectOutline(
        name: String,
        status: ProjectStatus,
        description: String,
        tasks: List<OutlineTaskDraft>,
        defaultPriority: Int,
    ): TaskProject {
        val projectId = "proj-${UUID.randomUUID().toString().replace("-", "").take(10)}"
        val validDrafts = tasks.filter { it.title.isNotBlank() }
        val taskIds = validDrafts.map { "task-${UUID.randomUUID().toString().replace("-", "").take(10)}" }
        val project = TaskProject(
            id = projectId,
            name = name.trim(),
            status = status,
            description = description.trim(),
            sortOrder = _projects.value.size,
            taskCount = validDrafts.size,
        )
        val createdTasks = validDrafts.mapIndexed { idx, draft ->
            val tid = taskIds[idx]
            val subItems = draft.subtasks.mapNotNull { it.trim().takeIf(String::isNotEmpty) }
                .mapIndexed { sIdx, sub ->
                    SubtaskItem(
                        id = "sub-${UUID.randomUUID().toString().replace("-", "").take(10)}",
                        taskId = tid,
                        title = sub,
                        position = sIdx,
                    )
                }
            TaskItem(
                id = tid,
                title = draft.title.trim(),
                priority = defaultPriority,
                projectId = projectId,
                subtasks = subItems,
            )
        }
        _projects.update { it + project }
        _tasks.update { createdTasks + it }
        withContext(Dispatchers.IO) {
            persistProjects(_projects.value)
            persistTasks(_tasks.value)
            outbox?.enqueue(
                method = "POST",
                path = "/api/task-projects/outline",
                bodyJson = TasksApi.toProjectOutlinePayload(
                    projectId = projectId,
                    name = name,
                    status = status,
                    description = description,
                    tasks = validDrafts,
                    defaultPriority = defaultPriority,
                    taskIds = taskIds,
                ).toString(),
            )
        }
        if (outbox != null) {
            onLocalMutation()
        } else {
            runCatching {
                api.createProjectOutline(
                    name = name,
                    status = status,
                    description = description,
                    tasks = validDrafts,
                    defaultPriority = defaultPriority,
                    projectId = projectId,
                    taskIds = taskIds,
                )
            }
        }
        return project
    }

    override suspend fun createTask(
        title: String,
        description: String,
        dueDate: String?,
        reminderTime: String?,
        priority: Int,
        projectId: String?,
        sourceEntryId: String?,
        recurrence: TaskRecurrence,
        subtasks: List<String>,
    ): TaskItem {
        val taskId = "task-${UUID.randomUUID().toString().replace("-", "").take(10)}"
        val cleanedSubs = subtasks.mapNotNull { it.trim().takeIf(String::isNotEmpty) }
        val subItems = cleanedSubs.mapIndexed { idx, sub ->
            SubtaskItem(
                id = "sub-${UUID.randomUUID().toString().replace("-", "").take(10)}",
                taskId = taskId,
                title = sub,
                position = idx,
            )
        }
        val task = TaskItem(
            id = taskId,
            title = title.trim(),
            description = description.trim(),
            dueDate = dueDate,
            reminderTime = reminderTime?.takeIf { it.isNotBlank() },
            priority = priority,
            projectId = projectId,
            sourceEntryId = sourceEntryId,
            recurrence = recurrence,
            subtasks = subItems,
        )
        _tasks.update { listOf(task) + it }
        withContext(Dispatchers.IO) {
            persistTasks(_tasks.value)
            outbox?.enqueue(
                method = "POST",
                path = "/api/tasks",
                bodyJson = TasksApi.toTaskCreatePayload(
                    id = taskId,
                    title = task.title,
                    description = task.description,
                    dueDate = dueDate,
                    reminderTime = task.reminderTime,
                    priority = priority,
                    projectId = projectId,
                    sourceEntryId = sourceEntryId,
                    recurrence = recurrence,
                    subtasks = cleanedSubs,
                ).toString(),
            )
        }
        if (outbox != null) {
            onLocalMutation()
        } else {
            runCatching {
                api.createTask(
                    title = task.title,
                    description = task.description,
                    dueDate = dueDate,
                    reminderTime = task.reminderTime,
                    priority = priority,
                    projectId = projectId,
                    sourceEntryId = sourceEntryId,
                    recurrence = recurrence,
                    subtasks = cleanedSubs,
                    id = taskId,
                )
            }
        }
        return task
    }

    override suspend fun updateTaskReminder(taskId: String, reminderTime: String?) {
        val clean = reminderTime?.takeIf { it.isNotBlank() }
        _tasks.update { list -> list.map { if (it.id == taskId) it.copy(reminderTime = clean) else it } }
        withContext(Dispatchers.IO) {
            persistTasks(_tasks.value)
            outbox?.enqueue(
                method = "PUT",
                path = "/api/tasks/$taskId",
                bodyJson = TasksApi.toReminderUpdatePayload(clean).toString(),
            )
        }
        if (outbox != null) {
            onLocalMutation()
        } else {
            runCatching { api.updateTaskReminder(taskId, clean) }
        }
    }

    override suspend fun toggleTask(taskId: String) {
        _tasks.update { list -> list.map { if (it.id == taskId) it.copy(isCompleted = !it.isCompleted) else it } }
        withContext(Dispatchers.IO) {
            persistTasks(_tasks.value)
            outbox?.enqueue(
                method = "POST",
                path = "/api/tasks/$taskId/toggle",
                bodyJson = JSONObject().apply { put("force_complete", false) }.toString(),
            )
        }
        if (outbox != null) {
            onLocalMutation()
        } else {
            runCatching { api.toggleTask(taskId) }
        }
    }

    override suspend fun deleteTask(taskId: String) {
        _tasks.update { list -> list.filterNot { it.id == taskId } }
        withContext(Dispatchers.IO) {
            persistTasks(_tasks.value)
            outbox?.enqueue(method = "DELETE", path = "/api/tasks/$taskId")
        }
        if (outbox != null) {
            onLocalMutation()
        } else {
            runCatching { api.deleteTask(taskId) }
        }
    }

    override suspend fun addSubtask(taskId: String, title: String) {
        val cleaned = title.trim()
        if (cleaned.isEmpty()) return
        val subId = "sub-${UUID.randomUUID().toString().replace("-", "").take(10)}"
        _tasks.update { list ->
            list.map { t ->
                if (t.id != taskId) t
                else t.copy(
                    subtasks = t.subtasks + SubtaskItem(
                        id = subId,
                        taskId = taskId,
                        title = cleaned,
                        position = t.subtasks.size,
                    ),
                )
            }
        }
        withContext(Dispatchers.IO) {
            persistTasks(_tasks.value)
            outbox?.enqueue(
                method = "POST",
                path = "/api/tasks/$taskId/subtasks",
                bodyJson = TasksApi.toSubtaskCreatePayload(subId, cleaned).toString(),
            )
        }
        if (outbox != null) {
            onLocalMutation()
        } else {
            runCatching { api.createSubtask(taskId, cleaned, subId) }
        }
    }

    override suspend fun toggleSubtask(taskId: String, subtaskId: String, isCompleted: Boolean) {
        _tasks.update { list ->
            list.map { t ->
                if (t.id != taskId) t
                else t.copy(
                    subtasks = t.subtasks.map { s ->
                        if (s.id == subtaskId) s.copy(isCompleted = isCompleted) else s
                    },
                )
            }
        }
        withContext(Dispatchers.IO) {
            persistTasks(_tasks.value)
            outbox?.enqueue(
                method = "PUT",
                path = "/api/tasks/$taskId/subtasks/$subtaskId",
                bodyJson = JSONObject().apply { put("is_completed", isCompleted) }.toString(),
            )
        }
        if (outbox != null) {
            onLocalMutation()
        } else {
            runCatching { api.updateSubtask(taskId, subtaskId, isCompleted) }
        }
    }

    override suspend fun deleteSubtask(taskId: String, subtaskId: String) {
        _tasks.update { list ->
            list.map { t ->
                if (t.id != taskId) t
                else t.copy(subtasks = t.subtasks.filterNot { it.id == subtaskId })
            }
        }
        withContext(Dispatchers.IO) {
            persistTasks(_tasks.value)
            outbox?.enqueue(method = "DELETE", path = "/api/tasks/$taskId/subtasks/$subtaskId")
        }
        if (outbox != null) {
            onLocalMutation()
        } else {
            runCatching { api.deleteSubtask(taskId, subtaskId) }
        }
    }
}
