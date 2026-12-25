package com.smruthijournal.habits

import com.smruthijournal.tasks.currentIsoDate
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import java.util.UUID

internal interface HabitsRepository {
    val habits: StateFlow<List<HabitItem>>

    suspend fun refresh()
    suspend fun createHabit(name: String, color: String = "#10b981")
    suspend fun deleteHabit(habitId: String)
    suspend fun toggleCheckIn(habitId: String, checkDate: String, currentlyCompleted: Boolean)
}

internal class InMemoryHabitsRepository : HabitsRepository {
    private val _habits = MutableStateFlow<List<HabitItem>>(emptyList())
    override val habits: StateFlow<List<HabitItem>> = _habits.asStateFlow()

    override suspend fun refresh() = Unit

    override suspend fun createHabit(name: String, color: String) {
        val days = (-6..0).map { offset -> HabitDayStatus(currentIsoDate(offset), false) }
        val habit = HabitItem(
            id = "hab-${UUID.randomUUID().toString().take(8)}",
            name = name.trim(),
            color = color,
            checkedToday = false,
            days = days,
        )
        _habits.update { it + habit }
    }

    override suspend fun deleteHabit(habitId: String) {
        _habits.update { list -> list.filterNot { it.id == habitId } }
    }

    override suspend fun toggleCheckIn(habitId: String, checkDate: String, currentlyCompleted: Boolean) {
        val today = currentIsoDate(0)
        _habits.update { list ->
            list.map { h ->
                if (h.id != habitId) h
                else {
                    val updatedDays = h.days.map { d ->
                        if (d.date == checkDate) d.copy(completed = !currentlyCompleted) else d
                    }
                    h.copy(
                        days = updatedDays,
                        checkedToday = updatedDays.lastOrNull { it.date == today }?.completed ?: h.checkedToday,
                    )
                }
            }
        }
    }
}

internal class RemoteHabitsRepository(private val api: HabitsApi) : HabitsRepository {
    private val _habits = MutableStateFlow<List<HabitItem>>(emptyList())
    override val habits: StateFlow<List<HabitItem>> = _habits.asStateFlow()

    override suspend fun refresh() {
        runCatching { _habits.value = api.fetchHabits() }
    }

    override suspend fun createHabit(name: String, color: String) {
        runCatching {
            val created = api.createHabit(name.trim(), color)
            _habits.update { it + created }
        }
    }

    override suspend fun deleteHabit(habitId: String) {
        runCatching {
            api.deleteHabit(habitId)
            _habits.update { list -> list.filterNot { it.id == habitId } }
        }
    }

    override suspend fun toggleCheckIn(habitId: String, checkDate: String, currentlyCompleted: Boolean) {
        runCatching {
            val updated = if (currentlyCompleted) {
                api.undoCheckIn(habitId, checkDate)
            } else {
                api.checkIn(habitId, checkDate)
            }
            _habits.update { list -> list.map { if (it.id == habitId) updated else it } }
        }
    }
}
