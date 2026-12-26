package com.smruthijournal.settings

import com.smruthijournal.core.offline.CacheKeys
import com.smruthijournal.core.offline.CacheStore
import com.smruthijournal.core.offline.OutboxStore
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.withContext
import org.json.JSONObject

internal interface SettingsRepository {
    val settings: StateFlow<AppSettingsState>
    val systemInfo: StateFlow<SystemInfoState?>

    suspend fun refresh()
    suspend fun update(
        defaultTab: String? = null,
        theme: String? = null,
        defaultRegion: String? = null,
        defaultJournalBook: String? = null,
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

    private val _systemInfo = MutableStateFlow<SystemInfoState?>(null)
    override val systemInfo: StateFlow<SystemInfoState?> = _systemInfo.asStateFlow()

    override suspend fun refresh() = Unit

    override suspend fun update(
        defaultTab: String?,
        theme: String?,
        defaultRegion: String?,
        defaultJournalBook: String?,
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
                defaultRegion = defaultRegion ?: cur.defaultRegion,
                defaultJournalBook = defaultJournalBook ?: cur.defaultJournalBook,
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

/** Offline-first FastAPI-backed settings repository using SQLite cache + FIFO outbox. */
internal class RemoteSettingsRepository(
    private val api: SettingsApi,
    private val cache: CacheStore? = null,
    private val outbox: OutboxStore? = null,
    private val onLocalMutation: () -> Unit = {},
) : SettingsRepository {
    private val _settings = MutableStateFlow(loadCached())
    override val settings: StateFlow<AppSettingsState> = _settings.asStateFlow()

    private val _systemInfo = MutableStateFlow<SystemInfoState?>(null)
    override val systemInfo: StateFlow<SystemInfoState?> = _systemInfo.asStateFlow()

    private fun loadCached(): AppSettingsState {
        val raw = cache?.read(CacheKeys.SETTINGS) ?: return AppSettingsState()
        return runCatching { SettingsApi.parse(JSONObject(raw)) }.getOrDefault(AppSettingsState())
    }

    private fun persist(state: AppSettingsState) {
        cache?.write(CacheKeys.SETTINGS, SettingsApi.toJson(state).toString())
    }

    override suspend fun refresh() {
        runCatching { _systemInfo.value = api.fetchSystemInfo() }
        if ((outbox?.count() ?: 0) > 0) return
        runCatching {
            val remote = api.fetchSettings()
            _settings.value = remote
            withContext(Dispatchers.IO) { persist(remote) }
        }
    }

    override suspend fun update(
        defaultTab: String?,
        theme: String?,
        defaultRegion: String?,
        defaultJournalBook: String?,
        defaultTaskView: String?,
        defaultTaskPriority: Int?,
        showCompletedTasks: Boolean?,
        taskRemindersEnabled: Boolean?,
        defaultTaskReminderTime: String?,
        habitReminderEnabled: Boolean?,
        habitReminderTime: String?,
    ) {
        val cleanRegion = defaultRegion?.trim()?.takeIf { it.isNotEmpty() }
        val cleanBook = defaultJournalBook?.trim()?.takeIf { it.isNotEmpty() }
        _settings.update { cur ->
            cur.copy(
                defaultTab = defaultTab ?: cur.defaultTab,
                theme = theme ?: cur.theme,
                defaultRegion = cleanRegion ?: cur.defaultRegion,
                defaultJournalBook = cleanBook ?: cur.defaultJournalBook,
                defaultTaskView = defaultTaskView ?: cur.defaultTaskView,
                defaultTaskPriority = defaultTaskPriority ?: cur.defaultTaskPriority,
                showCompletedTasks = showCompletedTasks ?: cur.showCompletedTasks,
                taskRemindersEnabled = taskRemindersEnabled ?: cur.taskRemindersEnabled,
                defaultTaskReminderTime = defaultTaskReminderTime ?: cur.defaultTaskReminderTime,
                habitReminderEnabled = habitReminderEnabled ?: cur.habitReminderEnabled,
                habitReminderTime = habitReminderTime ?: cur.habitReminderTime,
            )
        }
        val payload = JSONObject().apply {
            defaultTab?.let { put("default_tab", it) }
            theme?.let { put("theme", it) }
            cleanRegion?.let { put("default_region", it) }
            cleanBook?.let { put("default_journal_book", it) }
            defaultTaskView?.let { put("default_task_view", it) }
            defaultTaskPriority?.let { put("default_task_priority", it) }
            showCompletedTasks?.let { put("show_completed_tasks", it) }
            taskRemindersEnabled?.let { put("task_reminders_enabled", it) }
            defaultTaskReminderTime?.let { put("default_task_reminder_time", it) }
            habitReminderEnabled?.let { put("habit_reminder_enabled", it) }
            habitReminderTime?.let { put("habit_reminder_time", it) }
        }
        if (payload.length() == 0) return
        withContext(Dispatchers.IO) {
            persist(_settings.value)
            outbox?.enqueue(
                method = "PUT",
                path = "/api/settings",
                bodyJson = payload.toString(),
            )
        }
        if (outbox != null) {
            onLocalMutation()
        } else {
            runCatching { api.updateSettings(payload) }
        }
    }

    override suspend fun reset() {
        _settings.value = AppSettingsState()
        withContext(Dispatchers.IO) {
            persist(_settings.value)
            outbox?.enqueue(
                method = "POST",
                path = "/api/settings/reset",
                bodyJson = "{}",
            )
        }
        if (outbox != null) {
            onLocalMutation()
        } else {
            runCatching { api.resetSettings() }
        }
    }
}
