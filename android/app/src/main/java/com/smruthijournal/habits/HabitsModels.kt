package com.smruthijournal.habits

internal data class HabitDayStatus(
    val date: String, // YYYY-MM-DD
    val completed: Boolean,
)

internal data class HabitItem(
    val id: String,
    val name: String,
    val color: String = "#10b981",
    val checkedToday: Boolean = false,
    val days: List<HabitDayStatus> = emptyList(),
)
