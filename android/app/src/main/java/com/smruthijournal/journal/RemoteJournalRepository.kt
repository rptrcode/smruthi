package com.smruthijournal.journal

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

internal data class BackendSyncStatus(
    val connected: Boolean = false,
    val baseUrl: String = "",
    val message: String = "Local sample mode",
)

/** FastAPI-backed repository with graceful fallback to local sample data when offline. */
internal class RemoteJournalRepository(
    private val api: JournalApi,
    private val fallback: InMemoryJournalRepository = InMemoryJournalRepository(),
) : JournalRepository {

    private val _books = MutableStateFlow(fallback.books.value)
    override val books: StateFlow<List<JournalBook>> = _books.asStateFlow()

    private val _entries = MutableStateFlow(fallback.entries.value)
    override val entries: StateFlow<List<JournalEntry>> = _entries.asStateFlow()

    private val _syncStatus = MutableStateFlow(
        BackendSyncStatus(
            connected = false,
            baseUrl = api.baseUrl,
            message = "Connecting to ${api.baseUrl}...",
        ),
    )
    override val syncStatus: StateFlow<BackendSyncStatus> = _syncStatus.asStateFlow()

    override suspend fun refresh() {
        runCatching {
            val healthy = api.checkHealth()
            if (!healthy) error("Health check returned non-ok status")
            val remoteBooks = api.fetchBooks()
            val remoteEntries = api.fetchEntries()
            _books.value = remoteBooks
            _entries.value = remoteEntries
            _syncStatus.value = BackendSyncStatus(
                connected = true,
                baseUrl = api.baseUrl,
                message = "Connected to FastAPI (${remoteEntries.size} entries)",
            )
        }.onFailure { err ->
            _syncStatus.value = BackendSyncStatus(
                connected = false,
                baseUrl = api.baseUrl,
                message = "Offline fallback (${err.message ?: "server unreachable"})",
            )
        }
    }

    override suspend fun addEntry(entry: JournalEntry) {
        val result = runCatching { api.createEntry(entry) }
        result.onSuccess { saved ->
            _entries.update { listOf(saved) + it }
            _syncStatus.value = BackendSyncStatus(
                connected = true,
                baseUrl = api.baseUrl,
                message = "Saved to FastAPI (${_entries.value.size} entries)",
            )
        }.onFailure { err ->
            fallback.addEntry(entry)
            _entries.value = fallback.entries.value
            _syncStatus.value = BackendSyncStatus(
                connected = false,
                baseUrl = api.baseUrl,
                message = "Saved locally only (${err.message ?: "offline"})",
            )
        }
    }

    override suspend fun updateEntry(entry: JournalEntry) {
        val result = runCatching { api.updateEntry(entry) }
        result.onSuccess { saved ->
            _entries.update { list -> list.map { if (it.id == saved.id) saved else it } }
            _syncStatus.value = BackendSyncStatus(
                connected = true,
                baseUrl = api.baseUrl,
                message = "Updated in FastAPI (${_entries.value.size} entries)",
            )
        }.onFailure { err ->
            fallback.updateEntry(entry)
            _entries.update { list -> list.map { if (it.id == entry.id) entry else it } }
            _syncStatus.value = BackendSyncStatus(
                connected = false,
                baseUrl = api.baseUrl,
                message = "Updated locally only (${err.message ?: "offline"})",
            )
        }
    }
}
