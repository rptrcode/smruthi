package com.smruthijournal.habits

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.smruthijournal.tasks.currentIsoDate
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

internal data class HabitsUiState(
    val habits: List<HabitItem> = emptyList(),
    val showComposer: Boolean = false,
)

internal class HabitsViewModel(
    private val repository: HabitsRepository = InMemoryHabitsRepository(),
) : ViewModel() {

    private val showComposer = MutableStateFlow(false)

    val state: StateFlow<HabitsUiState> = combine(
        repository.habits,
        showComposer,
    ) { habits, composer ->
        HabitsUiState(habits = habits, showComposer = composer)
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), HabitsUiState())

    init {
        refresh()
    }

    fun refresh() {
        viewModelScope.launch { repository.refresh() }
    }

    fun setComposerVisible(visible: Boolean) {
        showComposer.update { visible }
    }

    fun createHabit(name: String) {
        if (name.isBlank()) return
        viewModelScope.launch {
            repository.createHabit(name)
            showComposer.update { false }
        }
    }

    fun deleteHabit(habitId: String) {
        viewModelScope.launch { repository.deleteHabit(habitId) }
    }

    fun toggleToday(habit: HabitItem) {
        val today = habit.days.lastOrNull()?.date ?: currentIsoDate(0)
        toggleDay(habit.id, today, habit.checkedToday)
    }

    fun toggleDay(habitId: String, date: String, currentlyCompleted: Boolean) {
        viewModelScope.launch {
            repository.toggleCheckIn(habitId, date, currentlyCompleted)
        }
    }
}
