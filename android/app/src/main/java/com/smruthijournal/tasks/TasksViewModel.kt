package com.smruthijournal.tasks

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

internal data class TasksUiState(
    val projects: List<TaskProject> = emptyList(),
    val tasks: List<TaskItem> = emptyList(),
    val selectedView: TaskViewFilter = TaskViewFilter.ALL,
    val selectedProjectId: String? = null,
    val groupByProject: Boolean = false,
    val activeTask: TaskItem? = null,
    val showComposer: Boolean = false,
    val showProjectDialog: Boolean = false,
    val todayIso: String = currentIsoDate(),
) {
    val visibleTasks: List<TaskItem>
        get() = tasks
            .asSequence()
            .filter { selectedProjectId == null || it.projectId == selectedProjectId }
            .filter { task ->
                when (selectedView) {
                    TaskViewFilter.ALL -> !task.isCompleted
                    TaskViewFilter.COMPLETED -> task.isCompleted
                    TaskViewFilter.TODAY -> !task.isCompleted && task.dueDate != null && task.dueDate <= todayIso
                    TaskViewFilter.UPCOMING -> !task.isCompleted && task.dueDate != null && task.dueDate > todayIso
                    TaskViewFilter.SOMEDAY -> !task.isCompleted && task.dueDate == null
                }
            }
            .sortedWith(compareBy<TaskItem> { it.dueDate ?: "9999-12-31" }.thenBy { it.priority })
            .toList()

    fun projectById(id: String?): TaskProject? = id?.let { pid -> projects.firstOrNull { it.id == pid } }
}

internal fun currentIsoDate(offsetDays: Int = 0): String {
    val millis = System.currentTimeMillis() + offsetDays * 86_400_000L
    return SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(millis))
}

internal class TasksViewModel(
    private val repository: TasksRepository = InMemoryTasksRepository(),
) : ViewModel() {

    private data class LocalControls(
        val selectedView: TaskViewFilter = TaskViewFilter.ALL,
        val selectedProjectId: String? = null,
        val groupByProject: Boolean = false,
        val activeTaskId: String? = null,
        val showComposer: Boolean = false,
        val showProjectDialog: Boolean = false,
    )

    private val controls = MutableStateFlow(LocalControls())

    val state: StateFlow<TasksUiState> = combine(
        repository.projects,
        repository.tasks,
        controls,
    ) { projects, tasks, ctrl ->
        TasksUiState(
            projects = projects,
            tasks = tasks,
            selectedView = ctrl.selectedView,
            selectedProjectId = ctrl.selectedProjectId,
            groupByProject = ctrl.groupByProject,
            activeTask = ctrl.activeTaskId?.let { id -> tasks.firstOrNull { it.id == id } },
            showComposer = ctrl.showComposer,
            showProjectDialog = ctrl.showProjectDialog,
        )
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), TasksUiState())

    init {
        refresh()
    }

    fun refresh() {
        viewModelScope.launch { repository.refresh() }
    }

    fun selectView(view: TaskViewFilter) {
        controls.update { it.copy(selectedView = view) }
    }

    fun selectProject(projectId: String?) {
        controls.update { it.copy(selectedProjectId = projectId) }
    }

    fun toggleGroupByProject() {
        controls.update { it.copy(groupByProject = !it.groupByProject) }
    }

    fun openTask(taskId: String?) {
        controls.update { it.copy(activeTaskId = taskId) }
    }

    fun setComposerVisible(visible: Boolean) {
        controls.update { it.copy(showComposer = visible) }
    }

    fun setProjectDialogVisible(visible: Boolean) {
        controls.update { it.copy(showProjectDialog = visible) }
    }

    fun createProject(name: String, color: String = "#38bdf8") {
        if (name.isBlank()) return
        viewModelScope.launch {
            runCatching { repository.createProject(name, color) }
            controls.update { it.copy(showProjectDialog = false) }
        }
    }

    fun createProjectOutline(
        name: String,
        status: ProjectStatus,
        description: String,
        tasks: List<OutlineTaskDraft>,
        defaultPriority: Int = 4,
    ) {
        if (name.isBlank()) return
        viewModelScope.launch {
            runCatching {
                val proj = repository.createProjectOutline(
                    name = name,
                    status = status,
                    description = description,
                    tasks = tasks,
                    defaultPriority = defaultPriority,
                )
                controls.update {
                    it.copy(
                        showProjectDialog = false,
                        selectedProjectId = proj.id,
                        selectedView = TaskViewFilter.ALL,
                    )
                }
            }.onFailure {
                controls.update { it.copy(showProjectDialog = false) }
            }
        }
    }

    fun createTask(
        title: String,
        description: String,
        dueDate: String?,
        reminderTime: String? = null,
        priority: Int,
        projectId: String?,
        sourceEntryId: String? = null,
        recurrence: TaskRecurrence = TaskRecurrence.NONE,
        subtasks: List<String> = emptyList(),
    ) {
        if (title.isBlank()) return
        viewModelScope.launch {
            runCatching {
                repository.createTask(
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
            }
            controls.update { it.copy(showComposer = false) }
        }
    }

    fun updateTaskReminder(taskId: String, reminderTime: String?) {
        viewModelScope.launch { repository.updateTaskReminder(taskId, reminderTime) }
    }

    fun createTaskFromJournalEntry(entryId: String, title: String, defaultPriority: Int = 4) {
        viewModelScope.launch {
            runCatching {
                val created = repository.createTask(
                    title = title.ifBlank { "Follow up on journal note" },
                    description = "",
                    dueDate = currentIsoDate(),
                    priority = defaultPriority,
                    projectId = controls.value.selectedProjectId,
                    sourceEntryId = entryId,
                    recurrence = TaskRecurrence.NONE,
                    subtasks = emptyList(),
                )
                controls.update {
                    it.copy(
                        selectedView = TaskViewFilter.TODAY,
                        activeTaskId = created.id,
                    )
                }
            }
        }
    }

    fun toggleTask(taskId: String) {
        viewModelScope.launch { repository.toggleTask(taskId) }
    }

    fun deleteTask(taskId: String) {
        viewModelScope.launch {
            repository.deleteTask(taskId)
            controls.update { if (it.activeTaskId == taskId) it.copy(activeTaskId = null) else it }
        }
    }

    fun addSubtask(taskId: String, title: String) {
        viewModelScope.launch { repository.addSubtask(taskId, title) }
    }

    fun toggleSubtask(taskId: String, subtaskId: String, isCompleted: Boolean) {
        viewModelScope.launch { repository.toggleSubtask(taskId, subtaskId, isCompleted) }
    }

    fun deleteSubtask(taskId: String, subtaskId: String) {
        viewModelScope.launch { repository.deleteSubtask(taskId, subtaskId) }
    }
}
