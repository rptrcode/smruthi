package com.smruthijournal.reminders

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/** Persists scheduled reminder metadata locally for offline reboot rescheduling and stale-alarm cleanup. */
internal class ReminderStore(context: Context) {
    private val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun saveTaskReminders(reminders: List<ScheduledTaskReminder>) {
        val arr = JSONArray()
        reminders.forEach { item ->
            arr.put(
                JSONObject().apply {
                    put("task_id", item.taskId)
                    put("title", item.title)
                    put("due_date", item.dueDate)
                    put("reminder_time", item.reminderTime)
                    put("trigger_at", item.triggerAtMillis)
                },
            )
        }
        prefs.edit().putString(KEY_TASK_REMINDERS, arr.toString()).apply()
    }

    fun loadTaskReminders(): List<ScheduledTaskReminder> {
        val raw = prefs.getString(KEY_TASK_REMINDERS, null) ?: return emptyList()
        return runCatching {
            val arr = JSONArray(raw)
            List(arr.length()) { idx ->
                val obj = arr.getJSONObject(idx)
                ScheduledTaskReminder(
                    taskId = obj.getString("task_id"),
                    title = obj.getString("title"),
                    dueDate = obj.getString("due_date"),
                    reminderTime = obj.getString("reminder_time"),
                    triggerAtMillis = obj.getLong("trigger_at"),
                )
            }
        }.getOrDefault(emptyList())
    }

    fun saveHabitReminder(enabled: Boolean, timeHhMm: String) {
        prefs.edit()
            .putBoolean(KEY_HABIT_ENABLED, enabled)
            .putString(KEY_HABIT_TIME, timeHhMm)
            .apply()
    }

    fun loadHabitReminder(): Pair<Boolean, String> {
        val enabled = prefs.getBoolean(KEY_HABIT_ENABLED, true)
        val time = prefs.getString(KEY_HABIT_TIME, "20:00") ?: "20:00"
        return enabled to time
    }

    fun saveDefaultTaskTime(timeHhMm: String) {
        prefs.edit().putString(KEY_DEFAULT_TASK_TIME, timeHhMm).apply()
    }

    fun loadDefaultTaskTime(): String =
        prefs.getString(KEY_DEFAULT_TASK_TIME, "09:00") ?: "09:00"

    companion object {
        private const val PREFS_NAME = "smruthi_reminders"
        private const val KEY_TASK_REMINDERS = "task_reminders_json"
        private const val KEY_HABIT_ENABLED = "habit_enabled"
        private const val KEY_HABIT_TIME = "habit_time"
        private const val KEY_DEFAULT_TASK_TIME = "default_task_time"
    }
}
