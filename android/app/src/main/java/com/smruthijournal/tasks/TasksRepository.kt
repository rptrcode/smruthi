package com.smruthijournal.tasks

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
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
            id = "proj-${UUID.randomUUID().toString().take(8)}",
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
            id = "proj-${UUID.randomUUID().toString().take(8)}",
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
        val id = "task-${UUID.randomUUID().toString().take(8)}"
        val subItems = subtasks.mapNotNull { it.trim().takeIf(String::isNotEmpty) }
            .mapIndexed { idx, sub ->
                SubtaskItem(
                    id = "sub-${UUID.randomUUID().toString().take(8)}",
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
                        id = "sub-${UUID.randomUUID().toString().take(8)}",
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

internal class RemoteTasksRepository(private val api: TasksApi) : TasksRepository {
    private val _projects = MutableStateFlow<List<TaskProject>>(emptyList())
    private val _tasks = MutableStateFlow<List<TaskItem>>(emptyList())

    override val projects: StateFlow<List<TaskProject>> = _projects.asStateFlow()
    override val tasks: StateFlow<List<TaskItem>> = _tasks.asStateFlow()

    override suspend fun refresh() {
        runCatching {
            val projects = api.fetchProjects()
            val tasks = api.fetchTasks(includeCompleted = true)
            _projects.value = projects
            _tasks.value = tasks
        }
    }

    override suspend fun createProject(name: String, color: String): TaskProject {
        val created = api.createProject(name.trim(), color)
        _projects.update { it + created }
        return created
    }

    override suspend fun createProjectOutline(
        name: String,
        status: ProjectStatus,
        description: String,
        tasks: List<OutlineTaskDraft>,
        defaultPriority: Int,
    ): TaskProject {
        val (project, createdTasks) = api.createProjectOutline(
            name = name,
            status = status,
            description = description,
            tasks = tasks,
            defaultPriority = defaultPriority,
        )
        _projects.update { it + project }
        _tasks.update { createdTasks + it }
        refresh()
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
        val created = api.createTask(
            title = title.trim(),
            description = description.trim(),
            dueDate = dueDate,
            reminderTime = reminderTime,
            priority = priority,
            projectId = projectId,
            sourceEntryId = sourceEntryId,
            recurrence = recurrence,
            subtasks = subtasks,
        )
        _tasks.update { listOf(created) + it }
        refresh()
        return created
    }

    override suspend fun updateTaskReminder(taskId: String, reminderTime: String?) {
        runCatching {
            val updated = api.updateTaskReminder(taskId, reminderTime)
            _tasks.update { list -> list.map { if (it.id == taskId) updated else it } }
        }
    }

    override suspend fun toggleTask(taskId: String) {
        runCatching {
            val updated = api.toggleTask(taskId)
            _tasks.update { list -> list.map { if (it.id == taskId) updated else it } }
        }
    }

    override suspend fun deleteTask(taskId: String) {
        runCatching {
            api.deleteTask(taskId)
            _tasks.update { list -> list.filterNot { it.id == taskId } }
        }
    }

    override suspend fun addSubtask(taskId: String, title: String) {
        val cleaned = title.trim()
        if (cleaned.isEmpty()) return
        runCatching {
            val created = api.createSubtask(taskId, cleaned)
            _tasks.update { list ->
                list.map { t -> if (t.id == taskId) t.copy(subtasks = t.subtasks + created) else t }
            }
        }
    }

    override suspend fun toggleSubtask(taskId: String, subtaskId: String, isCompleted: Boolean) {
        runCatching {
            val updated = api.updateSubtask(taskId, subtaskId, isCompleted)
            _tasks.update { list ->
                list.map { t ->
                    if (t.id != taskId) t
                    else t.copy(subtasks = t.subtasks.map { if (it.id == subtaskId) updated else it })
                }
            }
        }
    }

    override suspend fun deleteSubtask(taskId: String, subtaskId: String) {
        runCatching {
            api.deleteSubtask(taskId, subtaskId)
            _tasks.update { list ->
                list.map { t ->
                    if (t.id != taskId) t
                    else t.copy(subtasks = t.subtasks.filterNot { it.id == subtaskId })
                }
            }
        }
    }
}
