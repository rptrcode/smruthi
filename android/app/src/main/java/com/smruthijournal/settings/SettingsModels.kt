package com.smruthijournal.settings

internal data class AppSettingsState(
    val defaultTab: String = "journal",
    val theme: String = "system",
    val defaultRegion: String = "Karnataka",
    val defaultJournalBook: String = "daily",
    val defaultTaskView: String = "today",
    val defaultTaskPriority: Int = 4,
    val showCompletedTasks: Boolean = false,
    val taskRemindersEnabled: Boolean = true,
    val defaultTaskReminderTime: String = "09:00",
    val habitReminderEnabled: Boolean = true,
    val habitReminderTime: String = "20:00",
)
