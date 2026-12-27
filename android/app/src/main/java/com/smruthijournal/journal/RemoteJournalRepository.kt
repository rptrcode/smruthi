package com.smruthijournal.journal

import com.smruthijournal.core.offline.CacheKeys
import com.smruthijournal.core.offline.CacheStore
import com.smruthijournal.core.offline.OutboxStore
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.withContext
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import org.json.JSONArray
import java.util.UUID

internal data class BackendSyncStatus(
    val connected: Boolean = false,
    val baseUrl: String = "",
    val message: String = "Local sample mode",
)

/** Offline-first FastAPI-backed journal repository using SQLite cache + FIFO outbox. */
internal class RemoteJournalRepository(
    private val api: JournalApi,
    private val cache: CacheStore? = null,
    private val outbox: OutboxStore? = null,
    private val onLocalMutation: () -> Unit = {},
) : JournalRepository {

    private val changes = Mutex()

    private val defaultBooks = listOf(
        JournalBook("daily", "Daily Journal", "Everyday reflections & logs"),
        JournalBook("ideas", "Ideas & Notes", "Raw thoughts & sparks"),
    )

    private val _books = MutableStateFlow(loadCachedBooks() ?: defaultBooks)
    override val books: StateFlow<List<JournalBook>> = _books.asStateFlow()

    private val _entries = MutableStateFlow(loadCachedEntries())
    override val entries: StateFlow<List<JournalEntry>> = _entries.asStateFlow()

    private val _syncStatus = MutableStateFlow(
        BackendSyncStatus(
            connected = false,
            baseUrl = api.baseUrl,
            message = "Connecting to ${api.baseUrl}...",
        ),
    )
    override val syncStatus: StateFlow<BackendSyncStatus> = _syncStatus.asStateFlow()

    private fun loadCachedBooks(): List<JournalBook>? {
        val raw = cache?.read(CacheKeys.JOURNAL_BOOKS) ?: return null
        return runCatching {
            val arr = JSONArray(raw)
            List(arr.length()) { JournalApi.parseBook(arr.getJSONObject(it)) }
        }.getOrNull()?.takeIf { it.isNotEmpty() }
    }

    private fun loadCachedEntries(): List<JournalEntry> {
        val raw = cache?.read(CacheKeys.JOURNAL_ENTRIES) ?: return emptyList()
        return runCatching {
            val arr = JSONArray(raw)
            List(arr.length()) { JournalApi.parseEntry(arr.getJSONObject(it)) }
        }.getOrDefault(emptyList())
    }

    private fun persistBooks(list: List<JournalBook>) {
        val arr = JSONArray()
        list.forEach { arr.put(JournalApi.toBookJson(it)) }
        cache?.write(CacheKeys.JOURNAL_BOOKS, arr.toString())
    }

    private fun persistEntries(list: List<JournalEntry>) {
        val arr = JSONArray()
        list.forEach { arr.put(JournalApi.toEntryJson(it)) }
        cache?.write(CacheKeys.JOURNAL_ENTRIES, arr.toString())
    }

    override suspend fun refresh(): Unit = changes.withLock {
        if ((outbox?.count() ?: 0) > 0) {
            // Do not overwrite unsynced local edits until outbox finishes replaying
            return@withLock
        }
        runCatching {
            val healthy = api.checkHealth()
            if (!healthy) error("Health check returned non-ok status")
            val remoteBooks = api.fetchBooks()
            val remoteEntries = api.fetchEntries()
            _books.value = remoteBooks
            _entries.value = remoteEntries
            withContext(Dispatchers.IO) {
                persistBooks(remoteBooks)
                persistEntries(remoteEntries)
            }
            _syncStatus.value = BackendSyncStatus(
                connected = true,
                baseUrl = api.baseUrl,
                message = "Connected to FastAPI (${remoteEntries.size} entries)",
            )
        }.onFailure { err ->
            _syncStatus.value = BackendSyncStatus(
                connected = false,
                baseUrl = api.baseUrl,
                message = "Offline cache (${_entries.value.size} entries · ${err.message ?: "server unreachable"})",
            )
        }
    }

    override suspend fun addEntry(entry: JournalEntry): Unit = changes.withLock {
        val assigned = entry.copy(
            id = entry.id.takeIf { it.isNotBlank() && !it.startsWith("local-") }
                ?: "e-${UUID.randomUUID().toString().replace("-", "").take(10)}",
        )
        _entries.update { listOf(assigned) + it.filterNot { e -> e.id == assigned.id } }
        withContext(Dispatchers.IO) {
            persistEntries(_entries.value)
            outbox?.enqueue(
                method = "POST",
                path = "/api/journal/entries",
                bodyJson = JournalApi.toCreatePayload(assigned).toString(),
            )
        }
        if (outbox != null) {
            onLocalMutation()
        } else {
            runCatching { api.createEntry(assigned) }
        }
    }

    override suspend fun updateEntry(entry: JournalEntry): Unit = changes.withLock {
        _entries.update { list -> list.map { if (it.id == entry.id) entry else it } }
        withContext(Dispatchers.IO) {
            persistEntries(_entries.value)
            outbox?.enqueue(
                method = "PUT",
                path = "/api/journal/entries/${entry.id}",
                bodyJson = JournalApi.toUpdatePayload(entry).toString(),
            )
        }
        if (outbox != null) {
            onLocalMutation()
        } else {
            runCatching { api.updateEntry(entry) }
        }
    }

    override suspend fun deleteEntry(entryId: String) =
        setTrashed(entryId, true)

    override suspend fun restoreEntry(entryId: String) =
        setTrashed(entryId, false)

    private suspend fun setTrashed(entryId: String, trashed: Boolean): Unit = changes.withLock {
        val trashedAtMs = if (trashed) System.currentTimeMillis() else null
        val updated = _entries.value.map { entry ->
            if (entry.id == entryId) entry.copy(trashedAtMs = trashedAtMs) else entry
        }
        withContext(Dispatchers.IO) {
            if (outbox != null) {
                outbox.enqueue(
                    method = if (trashed) "DELETE" else "POST",
                    path = if (trashed) "/api/journal/entries/$entryId" else "/api/journal/entries/$entryId/restore",
                )
            } else if (trashed) {
                api.deleteEntry(entryId)
            } else {
                api.restoreEntry(entryId)
            }
            persistEntries(updated)
        }
        _entries.value = updated
        if (outbox != null) onLocalMutation()
    }
}
