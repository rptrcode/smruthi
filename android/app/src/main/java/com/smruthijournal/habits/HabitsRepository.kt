package com.smruthijournal.habits

import com.smruthijournal.core.offline.CacheKeys
import com.smruthijournal.core.offline.CacheStore
import com.smruthijournal.core.offline.OutboxStore
import com.smruthijournal.tasks.currentIsoDate
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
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
            id = "hab-${UUID.randomUUID().toString().replace("-", "").take(10)}",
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

/** Offline-first FastAPI-backed habits repository using SQLite cache + FIFO outbox. */
internal class RemoteHabitsRepository(
    private val api: HabitsApi,
    private val cache: CacheStore? = null,
    private val outbox: OutboxStore? = null,
    private val onLocalMutation: () -> Unit = {},
) : HabitsRepository {
    private val _habits = MutableStateFlow(loadCached())
    override val habits: StateFlow<List<HabitItem>> = _habits.asStateFlow()

    private fun loadCached(): List<HabitItem> {
        val raw = cache?.read(CacheKeys.HABITS) ?: return emptyList()
        return runCatching {
            val arr = JSONArray(raw)
            List(arr.length()) { HabitsApi.parseHabit(arr.getJSONObject(it)) }
        }.getOrDefault(emptyList())
    }

    private fun persist(list: List<HabitItem>) {
        val arr = JSONArray()
        list.forEach { arr.put(HabitsApi.toJson(it)) }
        cache?.write(CacheKeys.HABITS, arr.toString())
    }

    override suspend fun refresh() {
        if ((outbox?.count() ?: 0) > 0) return
        runCatching {
            val remote = api.fetchHabits()
            _habits.value = remote
            withContext(Dispatchers.IO) { persist(remote) }
        }
    }

    override suspend fun createHabit(name: String, color: String) {
        val cleaned = name.trim()
        val habitId = "hab-${UUID.randomUUID().toString().replace("-", "").take(10)}"
        val days = (-6..0).map { offset -> HabitDayStatus(currentIsoDate(offset), false) }
        val habit = HabitItem(
            id = habitId,
            name = cleaned,
            color = color,
            checkedToday = false,
            days = days,
        )
        _habits.update { it + habit }
        withContext(Dispatchers.IO) {
            persist(_habits.value)
            outbox?.enqueue(
                method = "POST",
                path = "/api/habits",
                bodyJson = HabitsApi.toCreatePayload(habitId, cleaned, color).toString(),
            )
        }
        if (outbox != null) {
            onLocalMutation()
        } else {
            runCatching { api.createHabit(cleaned, color, habitId) }
        }
    }

    override suspend fun deleteHabit(habitId: String) {
        _habits.update { list -> list.filterNot { it.id == habitId } }
        withContext(Dispatchers.IO) {
            persist(_habits.value)
            outbox?.enqueue(method = "DELETE", path = "/api/habits/$habitId")
        }
        if (outbox != null) {
            onLocalMutation()
        } else {
            runCatching { api.deleteHabit(habitId) }
        }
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
        withContext(Dispatchers.IO) {
            persist(_habits.value)
            if (currentlyCompleted) {
                outbox?.enqueue(
                    method = "DELETE",
                    path = "/api/habits/$habitId/checkins/$checkDate",
                )
            } else {
                outbox?.enqueue(
                    method = "POST",
                    path = "/api/habits/$habitId/checkins",
                    bodyJson = JSONObject().apply { put("check_date", checkDate) }.toString(),
                )
            }
        }
        if (outbox != null) {
            onLocalMutation()
        } else {
            runCatching {
                if (currentlyCompleted) api.undoCheckIn(habitId, checkDate)
                else api.checkIn(habitId, checkDate)
            }
        }
    }
}
