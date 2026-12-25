package com.smruthijournal.records

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.smruthijournal.tasks.currentIsoDate
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

internal data class RecordsUiState(
    val records: List<RecordItem> = emptyList(),
    val selectedType: RecordType? = null, // null = All
    val expiringOnly: Boolean = false,
    val isSearchActive: Boolean = false,
    val searchQuery: String = "",
    val activeRecord: RecordItem? = null,
    val showComposer: Boolean = false,
) {
    val horizonIso: String get() = currentIsoDate(30)

    val expiringSoonRecords: List<RecordItem>
        get() = records.filter { it.expiryOrNextDate != null && it.expiryOrNextDate <= horizonIso }
            .sortedBy { it.expiryOrNextDate }

    val filteredRecords: List<RecordItem>
        get() {
            val q = searchQuery.trim().lowercase()
            return records
                .asSequence()
                .filter { !expiringOnly || (it.expiryOrNextDate != null && it.expiryOrNextDate <= horizonIso) }
                .filter { selectedType == null || it.recordType == selectedType }
                .filter { rec ->
                    if (q.isEmpty()) true
                    else rec.title.lowercase().contains(q) ||
                        rec.subtitle.lowercase().contains(q) ||
                        rec.locationOrStorage.lowercase().contains(q) ||
                        rec.notes.lowercase().contains(q) ||
                        rec.tags.any { it.lowercase().contains(q) }
                }
                .toList()
        }

    fun countFor(type: RecordType): Int = records.count { it.recordType == type }
}

internal class RecordsViewModel(
    private val repository: RecordsRepository = InMemoryRecordsRepository(),
) : ViewModel() {

    private data class Controls(
        val selectedType: RecordType? = null,
        val expiringOnly: Boolean = false,
        val isSearchActive: Boolean = false,
        val searchQuery: String = "",
        val activeRecordId: String? = null,
        val showComposer: Boolean = false,
    )

    private val controls = MutableStateFlow(Controls())

    val state: StateFlow<RecordsUiState> = combine(repository.records, controls) { records, ctrl ->
        RecordsUiState(
            records = records,
            selectedType = ctrl.selectedType,
            expiringOnly = ctrl.expiringOnly,
            isSearchActive = ctrl.isSearchActive,
            searchQuery = ctrl.searchQuery,
            activeRecord = ctrl.activeRecordId?.let { id -> records.firstOrNull { it.id == id } },
            showComposer = ctrl.showComposer,
        )
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), RecordsUiState())

    init {
        refresh()
    }

    fun refresh() {
        viewModelScope.launch { repository.refresh() }
    }

    fun selectType(type: RecordType?) {
        controls.update { it.copy(selectedType = type, expiringOnly = false) }
    }

    fun selectExpiringOnly() {
        controls.update { it.copy(selectedType = null, expiringOnly = !it.expiringOnly) }
    }

    fun toggleSearch() {
        controls.update {
            if (it.isSearchActive) it.copy(isSearchActive = false, searchQuery = "")
            else it.copy(isSearchActive = true)
        }
    }

    fun updateSearchQuery(query: String) {
        controls.update { it.copy(searchQuery = query) }
    }

    fun openRecord(recordId: String?) {
        controls.update { it.copy(activeRecordId = recordId) }
    }

    fun setComposerVisible(visible: Boolean) {
        controls.update { it.copy(showComposer = visible) }
    }

    fun createRecord(
        recordType: RecordType,
        title: String,
        subtitle: String,
        status: String,
        locationOrStorage: String,
        primaryDate: String?,
        expiryOrNextDate: String?,
        notes: String,
        tagsRaw: String,
    ) {
        val cleanTitle = title.trim()
        if (cleanTitle.isEmpty()) return
        val tags = tagsRaw.split(",").map { it.trim() }.filter { it.isNotEmpty() }
        val item = RecordItem(
            id = "",
            recordType = recordType,
            title = cleanTitle,
            subtitle = subtitle.trim(),
            status = status.trim().ifEmpty { recordType.defaultStatus },
            locationOrStorage = locationOrStorage.trim(),
            primaryDate = primaryDate?.trim()?.takeIf { it.isNotEmpty() },
            expiryOrNextDate = expiryOrNextDate?.trim()?.takeIf { it.isNotEmpty() },
            notes = notes.trim(),
            tags = tags,
        )
        viewModelScope.launch {
            runCatching { repository.createRecord(item) }
            controls.update { it.copy(showComposer = false) }
        }
    }

    fun updateRecord(
        recordId: String,
        recordType: RecordType,
        title: String,
        subtitle: String,
        status: String,
        locationOrStorage: String,
        primaryDate: String?,
        expiryOrNextDate: String?,
        notes: String,
        tagsRaw: String,
    ) {
        val existing = state.value.records.firstOrNull { it.id == recordId } ?: return
        val cleanTitle = title.trim()
        if (cleanTitle.isEmpty()) return
        val tags = tagsRaw.split(",").map { it.trim() }.filter { it.isNotEmpty() }
        val updated = existing.copy(
            recordType = recordType,
            title = cleanTitle,
            subtitle = subtitle.trim(),
            status = status.trim().ifEmpty { recordType.defaultStatus },
            locationOrStorage = locationOrStorage.trim(),
            primaryDate = primaryDate?.trim()?.takeIf { it.isNotEmpty() },
            expiryOrNextDate = expiryOrNextDate?.trim()?.takeIf { it.isNotEmpty() },
            notes = notes.trim(),
            tags = tags,
        )
        viewModelScope.launch { runCatching { repository.updateRecord(updated) } }
    }

    fun deleteRecord(recordId: String) {
        viewModelScope.launch {
            repository.deleteRecord(recordId)
            controls.update { if (it.activeRecordId == recordId) it.copy(activeRecordId = null) else it }
        }
    }
}
