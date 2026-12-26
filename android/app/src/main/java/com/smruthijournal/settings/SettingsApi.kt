package com.smruthijournal.settings

import com.smruthijournal.core.network.ApiClient
import org.json.JSONObject

/** Typed API client and JSON codec for Smruthi's UI-configurable /api/settings endpoints. */
internal class SettingsApi(private val client: ApiClient) {

    suspend fun fetchSettings(): AppSettingsState = parse(client.getJson("/api/settings"))

    suspend fun updateSettings(payload: JSONObject): AppSettingsState =
        parse(client.putJson("/api/settings", payload))

    suspend fun resetSettings(): AppSettingsState =
        parse(client.postJson("/api/settings/reset", JSONObject()))

    suspend fun fetchSystemInfo(): SystemInfoState =
        parseSystemInfo(client.getJson("/api/settings/system-info"))

    companion object {
        fun toJson(s: AppSettingsState): JSONObject = JSONObject().apply {
            put("default_tab", s.defaultTab)
            put("theme", s.theme)
            put("default_region", s.defaultRegion)
            put("default_journal_book", s.defaultJournalBook)
            put("default_task_view", s.defaultTaskView)
            put("default_task_priority", s.defaultTaskPriority)
            put("show_completed_tasks", s.showCompletedTasks)
            put("task_reminders_enabled", s.taskRemindersEnabled)
            put("default_task_reminder_time", s.defaultTaskReminderTime)
            put("habit_reminder_enabled", s.habitReminderEnabled)
            put("habit_reminder_time", s.habitReminderTime)
        }

        fun parse(obj: JSONObject): AppSettingsState = AppSettingsState(
            defaultTab = obj.optString("default_tab", "journal"),
            theme = obj.optString("theme", "system"),
            defaultRegion = obj.optString("default_region", "Karnataka"),
            defaultJournalBook = obj.optString("default_journal_book", "daily"),
            defaultTaskView = obj.optString("default_task_view", "today"),
            defaultTaskPriority = obj.optInt("default_task_priority", 4),
            showCompletedTasks = obj.optBoolean("show_completed_tasks", false),
            taskRemindersEnabled = obj.optBoolean("task_reminders_enabled", true),
            defaultTaskReminderTime = obj.optString("default_task_reminder_time", "09:00"),
            habitReminderEnabled = obj.optBoolean("habit_reminder_enabled", true),
            habitReminderTime = obj.optString("habit_reminder_time", "20:00"),
        )

        fun parseSystemInfo(obj: JSONObject): SystemInfoState = SystemInfoState(
            authEnforced = obj.optBoolean("auth_enforced", false),
            sessionHours = obj.optInt("session_hours", 8),
            transcriptionBackend = obj.optString("transcription_backend", "stub"),
            transcriptionModel = obj.optString("transcription_model", "base"),
            maxUploadMb = obj.optInt("max_upload_mb", 25),
            backupAgeConfigured = obj.optBoolean("backup_age_configured", false),
            configSource = obj.optString("config_source", "built-in defaults"),
        )
    }
}
