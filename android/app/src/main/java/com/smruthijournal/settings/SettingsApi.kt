package com.smruthijournal.settings

import com.smruthijournal.core.network.ApiClient
import org.json.JSONObject

/** Typed API client for Smruthi's UI-configurable /api/settings endpoints. */
internal class SettingsApi(private val client: ApiClient) {

    suspend fun fetchSettings(): AppSettingsState = parse(client.getJson("/api/settings"))

    suspend fun updateSettings(payload: JSONObject): AppSettingsState =
        parse(client.putJson("/api/settings", payload))

    suspend fun resetSettings(): AppSettingsState =
        parse(client.postJson("/api/settings/reset", JSONObject()))

    private fun parse(obj: JSONObject): AppSettingsState = AppSettingsState(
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
}
