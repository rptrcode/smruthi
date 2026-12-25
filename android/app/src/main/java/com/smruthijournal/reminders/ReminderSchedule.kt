package com.smruthijournal.reminders

import com.smruthijournal.settings.AppSettingsState
import com.smruthijournal.tasks.TaskItem
import java.util.Calendar
import java.util.TimeZone

/** Pure, JVM-testable reminder trigger descriptor. */
internal data class ScheduledTaskReminder(
    val taskId: String,
    val title: String,
    val dueDate: String,
    val reminderTime: String,
    val triggerAtMillis: Long,
)

internal data class ScheduledHabitReminder(
    val enabled: Boolean,
    val timeHhMm: String,
    val triggerAtMillis: Long?,
)

internal object ReminderScheduleCalculator {
    fun parseHhMm(raw: String?): Pair<Int, Int>? {
        val cleaned = raw?.trim().orEmpty()
        val parts = cleaned.split(":")
        if (parts.size != 2) return null
        val hour = parts[0].toIntOrNull() ?: return null
        val minute = parts[1].toIntOrNull() ?: return null
        if (hour !in 0..23 || minute !in 0..59) return null
        return hour to minute
    }

    fun parseIsoDate(raw: String?): Triple<Int, Int, Int>? {
        val cleaned = raw?.trim().orEmpty()
        val parts = cleaned.split("-")
        if (parts.size != 3) return null
        val year = parts[0].toIntOrNull() ?: return null
        val month = parts[1].toIntOrNull() ?: return null
        val day = parts[2].toIntOrNull() ?: return null
        if (month !in 1..12 || day !in 1..31) return null
        return Triple(year, month, day)
    }

    fun computeTaskTriggerMillis(
        dueDate: String,
        reminderTime: String,
        nowMillis: Long,
        timeZone: TimeZone = TimeZone.getDefault(),
    ): Long? {
        val (year, month, day) = parseIsoDate(dueDate) ?: return null
        val (hour, minute) = parseHhMm(reminderTime) ?: return null
        val cal = Calendar.getInstance(timeZone).apply {
            clear()
            set(Calendar.YEAR, year)
            set(Calendar.MONTH, month - 1)
            set(Calendar.DAY_OF_MONTH, day)
            set(Calendar.HOUR_OF_DAY, hour)
            set(Calendar.MINUTE, minute)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        val trigger = cal.timeInMillis
        return if (trigger > nowMillis) trigger else null
    }

    fun computeNextDailyTriggerMillis(
        timeHhMm: String,
        nowMillis: Long,
        timeZone: TimeZone = TimeZone.getDefault(),
    ): Long? {
        val (hour, minute) = parseHhMm(timeHhMm) ?: return null
        val cal = Calendar.getInstance(timeZone).apply {
            timeInMillis = nowMillis
            set(Calendar.HOUR_OF_DAY, hour)
            set(Calendar.MINUTE, minute)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
            if (timeInMillis <= nowMillis) {
                add(Calendar.DAY_OF_YEAR, 1)
            }
        }
        return cal.timeInMillis
    }

    fun computeTomorrowMorningMillis(
        defaultTimeHhMm: String,
        nowMillis: Long,
        timeZone: TimeZone = TimeZone.getDefault(),
    ): Long {
        val (hour, minute) = parseHhMm(defaultTimeHhMm) ?: (9 to 0)
        val cal = Calendar.getInstance(timeZone).apply {
            timeInMillis = nowMillis
            add(Calendar.DAY_OF_YEAR, 1)
            set(Calendar.HOUR_OF_DAY, hour)
            set(Calendar.MINUTE, minute)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        return cal.timeInMillis
    }

    fun buildDesiredTaskReminders(
        tasks: List<TaskItem>,
        settings: AppSettingsState,
        nowMillis: Long,
        timeZone: TimeZone = TimeZone.getDefault(),
    ): List<ScheduledTaskReminder> {
        if (!settings.taskRemindersEnabled) return emptyList()
        return tasks.mapNotNull { task ->
            if (task.isCompleted) return@mapNotNull null
            val due = task.dueDate ?: return@mapNotNull null
            val time = task.reminderTime ?: settings.defaultTaskReminderTime
            val trigger = computeTaskTriggerMillis(due, time, nowMillis, timeZone) ?: return@mapNotNull null
            ScheduledTaskReminder(
                taskId = task.id,
                title = task.title,
                dueDate = due,
                reminderTime = time,
                triggerAtMillis = trigger,
            )
        }
    }

    fun buildDesiredHabitReminder(
        settings: AppSettingsState,
        nowMillis: Long,
        timeZone: TimeZone = TimeZone.getDefault(),
    ): ScheduledHabitReminder {
        if (!settings.habitReminderEnabled) {
            return ScheduledHabitReminder(
                enabled = false,
                timeHhMm = settings.habitReminderTime,
                triggerAtMillis = null,
            )
        }
        val trigger = computeNextDailyTriggerMillis(settings.habitReminderTime, nowMillis, timeZone)
        return ScheduledHabitReminder(
            enabled = true,
            timeHhMm = settings.habitReminderTime,
            triggerAtMillis = trigger,
        )
    }
}
