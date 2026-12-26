package com.smruthijournal.habits

import com.smruthijournal.core.network.ApiClient
import org.json.JSONArray
import org.json.JSONObject

/** Typed API client and JSON codec for Smruthi's FastAPI habits and 7-day check-ins endpoints. */
internal class HabitsApi(private val client: ApiClient) {

    suspend fun fetchHabits(): List<HabitItem> {
        val arr = client.getJsonArray("/api/habits")
        return List(arr.length()) { parseHabit(arr.getJSONObject(it)) }
    }

    suspend fun createHabit(name: String, color: String = "#10b981", id: String? = null): HabitItem {
        val payload = toCreatePayload(id, name, color)
        return parseHabit(client.postJson("/api/habits", payload))
    }

    suspend fun deleteHabit(habitId: String) {
        client.delete("/api/habits/$habitId")
    }

    suspend fun checkIn(habitId: String, checkDate: String? = null): HabitItem {
        val payload = JSONObject().apply {
            if (checkDate != null) put("check_date", checkDate)
        }
        return parseHabit(client.postJson("/api/habits/$habitId/checkins", payload))
    }

    suspend fun undoCheckIn(habitId: String, checkDate: String): HabitItem {
        return parseHabit(client.deleteForJson("/api/habits/$habitId/checkins/$checkDate"))
    }

    companion object {
        fun toCreatePayload(id: String?, name: String, color: String): JSONObject = JSONObject().apply {
            if (!id.isNullOrBlank()) put("id", id)
            put("name", name)
            put("color", color)
        }

        fun toJson(habit: HabitItem): JSONObject = JSONObject().apply {
            put("id", habit.id)
            put("name", habit.name)
            put("color", habit.color)
            put("checked_today", habit.checkedToday)
            val daysArr = JSONArray()
            habit.days.forEach { d ->
                daysArr.put(
                    JSONObject().apply {
                        put("date", d.date)
                        put("completed", d.completed)
                    },
                )
            }
            put("days", daysArr)
        }

        fun parseHabit(obj: JSONObject): HabitItem {
            val daysArr = obj.optJSONArray("days") ?: JSONArray()
            val days = List(daysArr.length()) { idx ->
                val d = daysArr.getJSONObject(idx)
                HabitDayStatus(
                    date = d.getString("date"),
                    completed = d.optBoolean("completed", false),
                )
            }
            return HabitItem(
                id = obj.getString("id"),
                name = obj.getString("name"),
                color = obj.optString("color", "#10b981"),
                checkedToday = obj.optBoolean("checked_today", false),
                days = days,
            )
        }
    }
}
