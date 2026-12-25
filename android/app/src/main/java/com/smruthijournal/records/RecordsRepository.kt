package com.smruthijournal.records

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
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
        val assigned = record.copy(id = "rec-${UUID.randomUUID().toString().take(8)}")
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

internal class RemoteRecordsRepository(private val api: RecordsApi) : RecordsRepository {
    private val _records = MutableStateFlow<List<RecordItem>>(emptyList())
    override val records: StateFlow<List<RecordItem>> = _records.asStateFlow()

    override suspend fun refresh() {
        runCatching { _records.value = api.fetchRecords() }
    }

    override suspend fun createRecord(record: RecordItem): RecordItem {
        val created = api.createRecord(record)
        _records.update { listOf(created) + it }
        return created
    }

    override suspend fun updateRecord(record: RecordItem): RecordItem {
        val updated = api.updateRecord(record)
        _records.update { list -> list.map { if (it.id == updated.id) updated else it } }
        return updated
    }

    override suspend fun deleteRecord(recordId: String) {
        runCatching {
            api.deleteRecord(recordId)
            _records.update { list -> list.filterNot { it.id == recordId } }
        }
    }
}
