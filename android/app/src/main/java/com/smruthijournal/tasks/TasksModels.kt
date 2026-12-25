package com.smruthijournal.tasks

internal enum class TaskViewFilter(val label: String, val apiValue: String) {
    TODAY("Today", "today"),
    UPCOMING("Upcoming", "upcoming"),
    SOMEDAY("Someday", "someday"),
    COMPLETED("Done", "completed"),
}

internal enum class TaskRecurrence(val label: String, val apiValue: String) {
    NONE("None", "none"),
    DAILY("Daily", "daily"),
    WEEKLY("Weekly", "weekly"),
    MONTHLY("Monthly", "monthly");

    companion object {
        fun fromApi(raw: String): TaskRecurrence =
            entries.firstOrNull { it.apiValue == raw } ?: NONE
    }
}

internal data class TaskProject(
    val id: String,
    val name: String,
    val color: String = "#38bdf8",
    val isFavorite: Boolean = false,
    val sortOrder: Int = 0,
    val taskCount: Int = 0,
)

internal data class SubtaskItem(
    val id: String,
    val taskId: String,
    val title: String,
    val isCompleted: Boolean = false,
    val position: Int = 0,
)

internal data class TaskItem(
    val id: String,
    val title: String,
    val description: String = "",
    val dueDate: String? = null, // YYYY-MM-DD
    val reminderTime: String? = null, // HH:MM
    val priority: Int = 4, // 1..4
    val projectId: String? = null,
    val sourceEntryId: String? = null,
    val isCompleted: Boolean = false,
    val recurrence: TaskRecurrence = TaskRecurrence.NONE,
    val subtasks: List<SubtaskItem> = emptyList(),
) {
    val completedSubtaskCount: Int get() = subtasks.count { it.isCompleted }
}
