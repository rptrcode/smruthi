package com.smruthijournal.journal

import java.util.Calendar
import org.junit.Assert.assertEquals
import org.junit.Test

class EntryScheduleTest {
    @Test
    fun changingDatePreservesSelectedTime() {
        val original = Calendar.getInstance().apply { set(2026, Calendar.DECEMBER, 27, 23, 45) }
        val selected = EntrySchedule(EntrySchedule(original.timeInMillis).withDate(2024, Calendar.FEBRUARY, 29))
        assertEquals(JournalDate(2024, 2, 29), selected.date)
        assertEquals("23:45", selected.timeLabel)
    }

    @Test
    fun changingTimePreservesSelectedDate() {
        val original = Calendar.getInstance().apply { set(2024, Calendar.FEBRUARY, 29, 23, 45) }
        val selected = EntrySchedule(EntrySchedule(original.timeInMillis).withTime(0, 5))
        assertEquals(JournalDate(2024, 2, 29), selected.date)
        assertEquals("00:05", selected.timeLabel)
    }
}
