package com.smruthijournal.reminders

import com.smruthijournal.settings.AppSettingsState
import com.smruthijournal.tasks.TaskItem
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar
import java.util.TimeZone

class ReminderScheduleTest {
    private val utc = TimeZone.getTimeZone("UTC")

    private fun utcMillis(year: Int, month: Int, day: Int, hour: Int, minute: Int): Long {
        return Calendar.getInstance(utc).apply {
            clear()
            set(year, month - 1, day, hour, minute, 0)
        }.timeInMillis
    }

    @Test
    fun parseValidAndInvalidTimes() {
        assertEquals(9 to 0, ReminderScheduleCalculator.parseHhMm("09:00"))
        assertEquals(23 to 59, ReminderScheduleCalculator.parseHhMm("23:59"))
        assertNull(ReminderScheduleCalculator.parseHhMm("24:00"))
        assertNull(ReminderScheduleCalculator.parseHhMm("not-a-time"))
        assertNull(ReminderScheduleCalculator.parseHhMm(null))
    }

    @Test
    fun desiredTaskRemindersSkipsCompletedPastAndNoDueDate() {
        val now = utcMillis(2026, 12, 26, 10, 0)
        val tasks = listOf(
            TaskItem(id = "t-future-explicit", title = "Call bank", dueDate = "2026-12-26", reminderTime = "14:30"),
            TaskItem(id = "t-future-default", title = "Pay bill", dueDate = "2026-12-27", reminderTime = null),
            TaskItem(id = "t-past", title = "Missed morning", dueDate = "2026-12-26", reminderTime = "08:00"),
            TaskItem(id = "t-done", title = "Done task", dueDate = "2026-12-28", reminderTime = "09:00", isCompleted = true),
            TaskItem(id = "t-someday", title = "Someday", dueDate = null, reminderTime = "09:00"),
        )
        val settings = AppSettingsState(
            taskRemindersEnabled = true,
            defaultTaskReminderTime = "09:00",
        )

        val scheduled = ReminderScheduleCalculator.buildDesiredTaskReminders(tasks, settings, now, utc)
        assertEquals(listOf("t-future-explicit", "t-future-default"), scheduled.map { it.taskId })
        assertEquals(utcMillis(2026, 12, 26, 14, 30), scheduled[0].triggerAtMillis)
        assertEquals(utcMillis(2026, 12, 27, 9, 0), scheduled[1].triggerAtMillis)
    }

    @Test
    fun desiredTaskRemindersReturnsEmptyWhenDisabled() {
        val now = utcMillis(2026, 12, 26, 10, 0)
        val tasks = listOf(
            TaskItem(id = "t-1", title = "Call bank", dueDate = "2026-12-27", reminderTime = "14:30"),
        )
        val settings = AppSettingsState(taskRemindersEnabled = false)
        assertTrue(ReminderScheduleCalculator.buildDesiredTaskReminders(tasks, settings, now, utc).isEmpty())
    }

    @Test
    fun habitReminderRollsOverToNextDayWhenTimePassed() {
        val morningNow = utcMillis(2026, 12, 26, 9, 0)
        val lateNow = utcMillis(2026, 12, 26, 21, 0)
        val settings = AppSettingsState(habitReminderEnabled = true, habitReminderTime = "20:00")

        val sameDay = ReminderScheduleCalculator.buildDesiredHabitReminder(settings, morningNow, utc)
        assertNotNull(sameDay.triggerAtMillis)
        assertEquals(utcMillis(2026, 12, 26, 20, 0), sameDay.triggerAtMillis)

        val nextDay = ReminderScheduleCalculator.buildDesiredHabitReminder(settings, lateNow, utc)
        assertEquals(utcMillis(2026, 12, 27, 20, 0), nextDay.triggerAtMillis)
    }
}
