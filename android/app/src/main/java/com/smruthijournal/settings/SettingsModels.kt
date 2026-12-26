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

internal data class SystemInfoState(
    val authEnforced: Boolean = false,
    val sessionHours: Int = 8,
    val transcriptionBackend: String = "stub",
    val transcriptionModel: String = "base",
    val maxUploadMb: Int = 25,
    val backupAgeConfigured: Boolean = false,
    val configSource: String = "built-in defaults",
)
