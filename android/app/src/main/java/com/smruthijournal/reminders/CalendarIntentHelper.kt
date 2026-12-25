package com.smruthijournal.reminders

import android.content.Context
import android.content.Intent
import android.provider.CalendarContract
import com.smruthijournal.tasks.TaskItem
import java.util.Calendar

/** Launches a prefilled system Calendar insert intent for a Smruthi task. */
internal object CalendarIntentHelper {
    fun buildInsertEventIntent(task: TaskItem): Intent {
        val intent = Intent(Intent.ACTION_INSERT).apply {
            data = CalendarContract.Events.CONTENT_URI
            putExtra(CalendarContract.Events.TITLE, task.title)
            if (task.description.isNotBlank()) {
                putExtra(CalendarContract.Events.DESCRIPTION, task.description)
            }
        }

        val parsedDate = ReminderScheduleCalculator.parseIsoDate(task.dueDate)
        if (parsedDate != null) {
            val (year, month, day) = parsedDate
            val parsedTime = ReminderScheduleCalculator.parseHhMm(task.reminderTime)
            if (parsedTime != null) {
                val (hour, minute) = parsedTime
                val startCal = Calendar.getInstance().apply {
                    clear()
                    set(year, month - 1, day, hour, minute, 0)
                }
                val startMs = startCal.timeInMillis
                intent.putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, startMs)
                intent.putExtra(CalendarContract.EXTRA_EVENT_END_TIME, startMs + 30 * 60 * 1000L)
                intent.putExtra(CalendarContract.EXTRA_EVENT_ALL_DAY, false)
            } else {
                val startCal = Calendar.getInstance().apply {
                    clear()
                    set(year, month - 1, day, 0, 0, 0)
                }
                intent.putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, startCal.timeInMillis)
                intent.putExtra(CalendarContract.EXTRA_EVENT_ALL_DAY, true)
            }
        }
        return intent
    }

    fun launchAddToCalendar(context: Context, task: TaskItem): Boolean {
        val intent = buildInsertEventIntent(task).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        return runCatching {
            context.startActivity(intent)
            true
        }.getOrDefault(false)
    }
}
