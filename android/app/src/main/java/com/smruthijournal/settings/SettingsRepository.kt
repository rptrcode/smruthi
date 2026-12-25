package com.smruthijournal.settings

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import org.json.JSONObject

internal interface SettingsRepository {
    val settings: StateFlow<AppSettingsState>

    suspend fun refresh()
    suspend fun update(
        defaultTab: String? = null,
        theme: String? = null,
        defaultTaskView: String? = null,
        defaultTaskPriority: Int? = null,
        showCompletedTasks: Boolean? = null,
        taskRemindersEnabled: Boolean? = null,
        defaultTaskReminderTime: String? = null,
        habitReminderEnabled: Boolean? = null,
        habitReminderTime: String? = null,
    )
    suspend fun reset()
}

internal class InMemorySettingsRepository : SettingsRepository {
    private val _settings = MutableStateFlow(AppSettingsState())
    override val settings: StateFlow<AppSettingsState> = _settings.asStateFlow()

    override suspend fun refresh() = Unit

    override suspend fun update(
        defaultTab: String?,
        theme: String?,
        defaultTaskView: String?,
        defaultTaskPriority: Int?,
        showCompletedTasks: Boolean?,
        taskRemindersEnabled: Boolean?,
        defaultTaskReminderTime: String?,
        habitReminderEnabled: Boolean?,
        habitReminderTime: String?,
    ) {
        _settings.update { cur ->
            cur.copy(
                defaultTab = defaultTab ?: cur.defaultTab,
                theme = theme ?: cur.theme,
                defaultTaskView = defaultTaskView ?: cur.defaultTaskView,
                defaultTaskPriority = defaultTaskPriority ?: cur.defaultTaskPriority,
                showCompletedTasks = showCompletedTasks ?: cur.showCompletedTasks,
                taskRemindersEnabled = taskRemindersEnabled ?: cur.taskRemindersEnabled,
                defaultTaskReminderTime = defaultTaskReminderTime ?: cur.defaultTaskReminderTime,
                habitReminderEnabled = habitReminderEnabled ?: cur.habitReminderEnabled,
                habitReminderTime = habitReminderTime ?: cur.habitReminderTime,
            )
        }
    }

    override suspend fun reset() {
        _settings.value = AppSettingsState()
    }
}

internal class RemoteSettingsRepository(private val api: SettingsApi) : SettingsRepository {
    private val _settings = MutableStateFlow(AppSettingsState())
    override val settings: StateFlow<AppSettingsState> = _settings.asStateFlow()

    override suspend fun refresh() {
        runCatching { _settings.value = api.fetchSettings() }
    }

    override suspend fun update(
        defaultTab: String?,
        theme: String?,
        defaultTaskView: String?,
        defaultTaskPriority: Int?,
        showCompletedTasks: Boolean?,
        taskRemindersEnabled: Boolean?,
        defaultTaskReminderTime: String?,
        habitReminderEnabled: Boolean?,
        habitReminderTime: String?,
    ) {
        val payload = JSONObject().apply {
            defaultTab?.let { put("default_tab", it) }
            theme?.let { put("theme", it) }
            defaultTaskView?.let { put("default_task_view", it) }
            defaultTaskPriority?.let { put("default_task_priority", it) }
            showCompletedTasks?.let { put("show_completed_tasks", it) }
            taskRemindersEnabled?.let { put("task_reminders_enabled", it) }
            defaultTaskReminderTime?.let { put("default_task_reminder_time", it) }
            habitReminderEnabled?.let { put("habit_reminder_enabled", it) }
            habitReminderTime?.let { put("habit_reminder_time", it) }
        }
        runCatching { _settings.value = api.updateSettings(payload) }
    }

    override suspend fun reset() {
        runCatching { _settings.value = api.resetSettings() }
    }
}
