package com.smruthijournal.journal

import com.smruthijournal.core.network.ApiClient
import org.json.JSONArray
import org.json.JSONObject
import java.net.URLEncoder

/** Typed API client and JSON codec for Smruthi's FastAPI journal endpoints. */
internal class JournalApi(private val client: ApiClient) {
    val baseUrl: String get() = client.baseUrl

    suspend fun searchCities(query: String): List<EntryLocation> {
        val results = client.getJsonArray("/api/journal/cities?q=${URLEncoder.encode(query, "UTF-8")}")
        return List(results.length()) { index ->
            val result = results.getJSONObject(index)
            EntryLocation(result.getString("place_name"), result.getString("region"), result.getDouble("latitude"), result.getDouble("longitude"))
        }
    }

    suspend fun checkHealth(): Boolean {
        val obj = client.getJson("/api/health")
        return obj.optString("status") == "ok"
    }

    suspend fun fetchBooks(): List<JournalBook> {
        val arr = client.getJsonArray("/api/journal/books")
        return List(arr.length()) { i -> parseBook(arr.getJSONObject(i)) }
    }

    suspend fun fetchEntries(): List<JournalEntry> {
        val arr = client.getJsonArray("/api/journal/entries?status=all")
        return List(arr.length()) { i -> parseEntry(arr.getJSONObject(i)) }
    }

    suspend fun createEntry(entry: JournalEntry): JournalEntry =
        parseEntry(client.postJson("/api/journal/entries", toCreatePayload(entry)))

    suspend fun updateEntry(entry: JournalEntry): JournalEntry =
        parseEntry(client.putJson("/api/journal/entries/${entry.id}", toUpdatePayload(entry)))

    suspend fun deleteEntry(entryId: String) {
        client.delete("/api/journal/entries/$entryId")
    }

    suspend fun restoreEntry(entryId: String) {
        client.executeRaw("POST", "/api/journal/entries/$entryId/restore")
    }

    companion object {
        fun toBookJson(book: JournalBook): JSONObject = JSONObject().apply {
            put("id", book.id)
            put("name", book.name)
            put("subtitle", book.subtitle)
        }

        fun parseBook(obj: JSONObject): JournalBook = JournalBook(
            id = obj.getString("id"),
            name = obj.getString("name"),
            subtitle = obj.optString("subtitle", ""),
        )

        fun toCreatePayload(entry: JournalEntry): JSONObject = JSONObject().apply {
            if (entry.id.isNotBlank()) put("id", entry.id)
            put("journal_id", entry.journalId)
            put("title", entry.title)
            put("body", entry.body)
            put(
                "entry_date",
                "${entry.date.year}-${entry.date.month.toString().padStart(2, '0')}-${entry.date.dayPadded()}",
            )
            put("time_label", entry.timeLabel)
            put("tags", JSONArray(entry.tags))
            entry.location?.let { loc ->
                put(
                    "location",
                    JSONObject().apply {
                        put("place_name", loc.placeName)
                        put("region", loc.region)
                        put("latitude", loc.latitude)
                        put("longitude", loc.longitude)
                    },
                )
            }
            if (entry.media.isNotEmpty()) {
                val mediaArr = JSONArray()
                entry.media.forEach { m ->
                    mediaArr.put(
                        JSONObject().apply {
                            put("id", m.id)
                            put("type", m.type.name)
                            put("caption", m.caption)
                            put("artwork", m.artwork.name)
                            m.durationOrSize?.let { put("duration_or_size", it) }
                        },
                    )
                }
                put("media", mediaArr)
            }
        }

        fun toUpdatePayload(entry: JournalEntry): JSONObject = JSONObject().apply {
            put("journal_id", entry.journalId)
            put("title", entry.title)
            put("body", entry.body)
            put(
                "entry_date",
                "${entry.date.year}-${entry.date.month.toString().padStart(2, '0')}-${entry.date.dayPadded()}",
            )
            put("time_label", entry.timeLabel)
            put("tags", JSONArray(entry.tags))
            if (entry.location != null) {
                put(
                    "location",
                    JSONObject().apply {
                        put("place_name", entry.location.placeName)
                        put("region", entry.location.region)
                        put("latitude", entry.location.latitude)
                        put("longitude", entry.location.longitude)
                    },
                )
            } else {
                put("location", JSONObject.NULL)
            }
        }

        fun toEntryJson(entry: JournalEntry): JSONObject = toCreatePayload(entry).apply {
            put("id", entry.id)
            put("trashed_at_ms", entry.trashedAtMs ?: JSONObject.NULL)
        }

        fun parseEntry(obj: JSONObject): JournalEntry {
            val dateParts = obj.getString("entry_date").split("-")
            val date = JournalDate(
                year = dateParts.getOrNull(0)?.toIntOrNull() ?: 2024,
                month = dateParts.getOrNull(1)?.toIntOrNull() ?: 6,
                day = dateParts.getOrNull(2)?.toIntOrNull() ?: 1,
            )
            val tagsArr = obj.optJSONArray("tags") ?: JSONArray()
            val tags = List(tagsArr.length()) { tagsArr.getString(it) }

            val mediaArr = obj.optJSONArray("media") ?: JSONArray()
            val media = List(mediaArr.length()) { idx ->
                val m = mediaArr.getJSONObject(idx)
                MediaAttachment(
                    id = m.optString("id", "m-$idx"),
                    type = runCatching { MediaType.valueOf(m.getString("type")) }.getOrDefault(MediaType.PHOTO),
                    caption = m.optString("caption", ""),
                    artwork = runCatching { ArtworkStyle.valueOf(m.optString("artwork", "SPA_SUNSET")) }
                        .getOrDefault(ArtworkStyle.SPA_SUNSET),
                    durationOrSize = if (m.isNull("duration_or_size")) null else m.optString("duration_or_size"),
                )
            }

            val location = obj.optJSONObject("location")?.let { loc ->
                EntryLocation(
                    placeName = loc.getString("place_name"),
                    region = loc.optString("region", ""),
                    latitude = loc.getDouble("latitude"),
                    longitude = loc.getDouble("longitude"),
                )
            }

            return JournalEntry(
                id = obj.getString("id"),
                journalId = obj.getString("journal_id"),
                title = obj.getString("title"),
                body = obj.getString("body"),
                date = date,
                timeLabel = obj.optString("time_label", ""),
                tags = tags,
                media = media,
                location = location,
                trashedAtMs = obj.optLong("trashed_at_ms").takeIf { !obj.isNull("trashed_at_ms") },
            )
        }
    }
}
