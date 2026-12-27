package com.smruthijournal.journal

import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale

/** Local journal date and time chosen in the entry composer. */
internal class EntrySchedule(val millis: Long) {
    private val calendar = Calendar.getInstance().apply { timeInMillis = millis }
    val year: Int get() = calendar.get(Calendar.YEAR)
    val month: Int get() = calendar.get(Calendar.MONTH)
    val day: Int get() = calendar.get(Calendar.DAY_OF_MONTH)
    val hour: Int get() = calendar.get(Calendar.HOUR_OF_DAY)
    val minute: Int get() = calendar.get(Calendar.MINUTE)
    val date: JournalDate get() = JournalDate(year, month + 1, day)
    val dateLabel: String get() = SimpleDateFormat("yyyy-MM-dd", Locale.getDefault()).format(calendar.time)
    val timeLabel: String get() = SimpleDateFormat("HH:mm", Locale.getDefault()).format(calendar.time)

    fun withDate(year: Int, month: Int, day: Int): Long =
        (calendar.clone() as Calendar).apply { set(year, month, day) }.timeInMillis

    fun withTime(hour: Int, minute: Int): Long =
        (calendar.clone() as Calendar).apply {
            set(Calendar.HOUR_OF_DAY, hour)
            set(Calendar.MINUTE, minute)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }.timeInMillis
}
