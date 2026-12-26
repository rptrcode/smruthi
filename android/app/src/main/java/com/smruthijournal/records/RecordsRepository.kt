package com.smruthijournal.records

import com.smruthijournal.core.offline.CacheKeys
import com.smruthijournal.core.offline.CacheStore
import com.smruthijournal.core.offline.OutboxStore
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.withContext
import org.json.JSONArray
import java.util.UUID

internal interface RecordsRepository {
    val records: StateFlow<List<RecordItem>>
    suspend fun refresh()
    suspend fun createRecord(record: RecordItem): RecordItem
    suspend fun updateRecord(record: RecordItem): RecordItem
    suspend fun deleteRecord(recordId: String)
}

internal class InMemoryRecordsRepository : RecordsRepository {
    private val _records = MutableStateFlow<List<RecordItem>>(emptyList())
    override val records: StateFlow<List<RecordItem>> = _records.asStateFlow()

    override suspend fun refresh() = Unit

    override suspend fun createRecord(record: RecordItem): RecordItem {
        val assigned = record.copy(id = "rec-${UUID.randomUUID().toString().replace("-", "").take(10)}")
        _records.update { listOf(assigned) + it }
        return assigned
    }

    override suspend fun updateRecord(record: RecordItem): RecordItem {
        _records.update { list -> list.map { if (it.id == record.id) record else it } }
        return record
    }

    override suspend fun deleteRecord(recordId: String) {
        _records.update { list -> list.filterNot { it.id == recordId } }
    }
}

/** Offline-first FastAPI-backed records repository using SQLite cache + FIFO outbox. */
internal class RemoteRecordsRepository(
    private val api: RecordsApi,
    private val cache: CacheStore? = null,
    private val outbox: OutboxStore? = null,
    private val onLocalMutation: () -> Unit = {},
) : RecordsRepository {
    private val _records = MutableStateFlow(loadCached())
    override val records: StateFlow<List<RecordItem>> = _records.asStateFlow()

    private fun loadCached(): List<RecordItem> {
        val raw = cache?.read(CacheKeys.RECORDS) ?: return emptyList()
        return runCatching {
            val arr = JSONArray(raw)
            List(arr.length()) { RecordsApi.parseRecord(arr.getJSONObject(it)) }
        }.getOrDefault(emptyList())
    }

    private fun persist(list: List<RecordItem>) {
        val arr = JSONArray()
        list.forEach { arr.put(RecordsApi.toJson(it)) }
        cache?.write(CacheKeys.RECORDS, arr.toString())
    }

    override suspend fun refresh() {
        if ((outbox?.count() ?: 0) > 0) return
        runCatching {
            val remote = api.fetchRecords()
            _records.value = remote
            withContext(Dispatchers.IO) { persist(remote) }
        }
    }

    override suspend fun createRecord(record: RecordItem): RecordItem {
        val assigned = record.copy(
            id = record.id.takeIf { it.isNotBlank() }
                ?: "rec-${UUID.randomUUID().toString().replace("-", "").take(10)}",
        )
        _records.update { listOf(assigned) + it.filterNot { r -> r.id == assigned.id } }
        withContext(Dispatchers.IO) {
            persist(_records.value)
            outbox?.enqueue(
                method = "POST",
                path = "/api/records",
                bodyJson = RecordsApi.toCreatePayload(assigned).toString(),
            )
        }
        if (outbox != null) {
            onLocalMutation()
        } else {
            runCatching { api.createRecord(assigned) }
        }
        return assigned
    }

    override suspend fun updateRecord(record: RecordItem): RecordItem {
        _records.update { list -> list.map { if (it.id == record.id) record else it } }
        withContext(Dispatchers.IO) {
            persist(_records.value)
            outbox?.enqueue(
                method = "PUT",
                path = "/api/records/${record.id}",
                bodyJson = RecordsApi.toUpdatePayload(record).toString(),
            )
        }
        if (outbox != null) {
            onLocalMutation()
        } else {
            runCatching { api.updateRecord(record) }
        }
        return record
    }

    override suspend fun deleteRecord(recordId: String) {
        _records.update { list -> list.filterNot { it.id == recordId } }
        withContext(Dispatchers.IO) {
            persist(_records.value)
            outbox?.enqueue(
                method = "DELETE",
                path = "/api/records/$recordId",
            )
        }
        if (outbox != null) {
            onLocalMutation()
        } else {
            runCatching { api.deleteRecord(recordId) }
        }
    }
}
