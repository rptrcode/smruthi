package com.smruthijournal.core.offline

import android.content.ContentValues

/** Key-value JSON snapshot cache for offline-first domain repositories. */
internal interface CacheStore {
    fun read(key: String): String?
    fun write(key: String, payloadJson: String)
    fun remove(key: String)
}

internal class SqliteCacheStore(private val db: LocalDatabase) : CacheStore {
    override fun read(key: String): String? {
        val cursor = db.readableDatabase.query(
            "entity_cache",
            arrayOf("payload_json"),
            "cache_key = ?",
            arrayOf(key),
            null,
            null,
            null,
        )
        return cursor.use { c ->
            if (c.moveToFirst()) c.getString(0) else null
        }
    }

    override fun write(key: String, payloadJson: String) {
        val values = ContentValues().apply {
            put("cache_key", key)
            put("payload_json", payloadJson)
            put("updated_at_ms", System.currentTimeMillis())
        }
        db.writableDatabase.insertWithOnConflict(
            "entity_cache",
            null,
            values,
            android.database.sqlite.SQLiteDatabase.CONFLICT_REPLACE,
        )
    }

    override fun remove(key: String) {
        db.writableDatabase.delete("entity_cache", "cache_key = ?", arrayOf(key))
    }
}

internal object CacheKeys {
    const val JOURNAL_BOOKS = "journal_books"
    const val JOURNAL_ENTRIES = "journal_entries"
    const val RECORDS = "records"
    const val BOOKS = "books"
    const val TASK_PROJECTS = "task_projects"
    const val TASKS = "tasks"
    const val HABITS = "habits"
    const val SETTINGS = "settings"
}
