package com.smruthijournal.settings

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch

internal class SettingsViewModel(
    private val repository: SettingsRepository = InMemorySettingsRepository(),
) : ViewModel() {

    val state: StateFlow<AppSettingsState> = repository.settings
    val systemInfo: StateFlow<SystemInfoState?> = repository.systemInfo

    init {
        refresh()
    }

    fun refresh() {
        viewModelScope.launch { repository.refresh() }
    }

    fun setDefaultTab(tab: String) {
        viewModelScope.launch { repository.update(defaultTab = tab) }
    }

    fun setTheme(theme: String) {
        viewModelScope.launch { repository.update(theme = theme) }
    }

    fun setDefaultRegion(region: String) {
        viewModelScope.launch { repository.update(defaultRegion = region) }
    }

    fun setDefaultJournalBook(bookId: String) {
        viewModelScope.launch { repository.update(defaultJournalBook = bookId) }
    }

    fun setDefaultTaskView(view: String) {
        viewModelScope.launch { repository.update(defaultTaskView = view) }
    }

    fun setDefaultTaskPriority(priority: Int) {
        viewModelScope.launch { repository.update(defaultTaskPriority = priority) }
    }

    fun setShowCompletedTasks(show: Boolean) {
        viewModelScope.launch { repository.update(showCompletedTasks = show) }
    }

    fun setTaskRemindersEnabled(enabled: Boolean) {
        viewModelScope.launch { repository.update(taskRemindersEnabled = enabled) }
    }

    fun setDefaultTaskReminderTime(timeHhMm: String) {
        viewModelScope.launch { repository.update(defaultTaskReminderTime = timeHhMm) }
    }

    fun setHabitReminderEnabled(enabled: Boolean) {
        viewModelScope.launch { repository.update(habitReminderEnabled = enabled) }
    }

    fun setHabitReminderTime(timeHhMm: String) {
        viewModelScope.launch { repository.update(habitReminderTime = timeHhMm) }
    }

    fun resetToDefaults() {
        viewModelScope.launch { repository.reset() }
    }
}
