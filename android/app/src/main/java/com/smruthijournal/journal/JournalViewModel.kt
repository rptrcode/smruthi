package com.smruthijournal.journal

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

internal data class JournalUiState(
    val books: List<JournalBook> = emptyList(),
    val selectedBookId: String = "daily",
    val selectedTab: JournalTab = JournalTab.LIST,
    val isSearchActive: Boolean = false,
    val searchQuery: String = "",
    val selectedMediaFilter: MediaFilter = MediaFilter.ALL,
    val entries: List<JournalEntry> = emptyList(),
    val selectedCalendarDate: JournalDate? = null,
    val selectedCluster: MapCluster? = null,
    val activeEntry: JournalEntry? = null,
    val showComposer: Boolean = false,
    val showBookSwitcher: Boolean = false,
    val syncStatus: BackendSyncStatus = BackendSyncStatus(),
) {
    val activeBook: JournalBook
        get() = books.firstOrNull { it.id == selectedBookId }
            ?: JournalBook("daily", "Daily Journal", "")

    val filteredEntries: List<JournalEntry>
        get() {
            val q = searchQuery.trim().lowercase()
            return entries
                .asSequence()
                .filter { selectedBookId == "all" || it.journalId == selectedBookId }
                .filter { entry ->
                    if (q.isEmpty()) true
                    else entry.title.lowercase().contains(q) ||
                        entry.body.lowercase().contains(q) ||
                        entry.tags.any { it.lowercase().contains(q) } ||
                        (entry.location?.placeName?.lowercase()?.contains(q) == true)
                }
                .sortedWith(compareByDescending<JournalEntry> { it.date }.thenByDescending { it.id })
                .toList()
        }

    val entriesByMonth: List<Pair<YearMonthKey, List<JournalEntry>>>
        get() = filteredEntries
            .groupBy { it.date.yearMonthKey() }
            .entries
            .sortedByDescending { it.key }
            .map { it.key to it.value }

    val filteredMedia: List<MediaGridItem>
        get() {
            val typeFilter = selectedMediaFilter.type
            return filteredEntries
                .flatMap { entry -> entry.media.map { MediaGridItem(entry, it) } }
                .filter { typeFilter == null || it.attachment.type == typeFilter }
        }

    val mapClusters: List<MapCluster>
        get() = filteredEntries
            .filter { it.location != null }
            .groupBy { it.location!!.placeName }
            .entries
            .map { (placeName, list) ->
                val firstLoc = list.first().location!!
                MapCluster(
                    id = placeName,
                    placeName = placeName,
                    region = firstLoc.region,
                    latitude = firstLoc.latitude,
                    longitude = firstLoc.longitude,
                    entries = list,
                )
            }
            .sortedByDescending { it.count }
}

internal class JournalViewModel(
    private val repository: JournalRepository = InMemoryJournalRepository(),
) : ViewModel() {

    private data class LocalControls(
        val selectedBookId: String = "all",
        val selectedTab: JournalTab = JournalTab.LIST,
        val isSearchActive: Boolean = false,
        val searchQuery: String = "",
        val selectedMediaFilter: MediaFilter = MediaFilter.ALL,
        val selectedCalendarDate: JournalDate? = null,
        val selectedClusterId: String? = null,
        val activeEntryId: String? = null,
        val showComposer: Boolean = false,
        val showBookSwitcher: Boolean = false,
    )

    private val controls = MutableStateFlow(LocalControls())

    val state: StateFlow<JournalUiState> = combine(
        repository.books,
        repository.entries,
        repository.syncStatus,
        controls,
    ) { books, entries, syncStatus, ctrl ->
        val ui = JournalUiState(
            books = books,
            selectedBookId = ctrl.selectedBookId,
            selectedTab = ctrl.selectedTab,
            isSearchActive = ctrl.isSearchActive,
            searchQuery = ctrl.searchQuery,
            selectedMediaFilter = ctrl.selectedMediaFilter,
            entries = entries,
            selectedCalendarDate = ctrl.selectedCalendarDate,
            showComposer = ctrl.showComposer,
            showBookSwitcher = ctrl.showBookSwitcher,
            syncStatus = syncStatus,
        )
        ui.copy(
            selectedCluster = ctrl.selectedClusterId?.let { id -> ui.mapClusters.firstOrNull { it.id == id } },
            activeEntry = ctrl.activeEntryId?.let { id -> entries.firstOrNull { it.id == id } },
        )
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), JournalUiState())

    init {
        refreshFromBackend()
    }

    fun refreshFromBackend() {
        viewModelScope.launch { repository.refresh() }
    }

    fun selectTab(tab: JournalTab) {
        controls.update { it.copy(selectedTab = tab, selectedCalendarDate = null, selectedClusterId = null) }
    }

    fun selectBook(bookId: String) {
        controls.update {
            it.copy(
                selectedBookId = bookId,
                showBookSwitcher = false,
                selectedCalendarDate = null,
                selectedClusterId = null,
            )
        }
    }

    fun setBookSwitcherVisible(visible: Boolean) {
        controls.update { it.copy(showBookSwitcher = visible) }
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

    fun selectMediaFilter(filter: MediaFilter) {
        controls.update { it.copy(selectedMediaFilter = filter) }
    }

    fun selectCalendarDate(date: JournalDate?) {
        controls.update { it.copy(selectedCalendarDate = date) }
    }

    fun selectCluster(clusterId: String?) {
        controls.update { it.copy(selectedClusterId = clusterId) }
    }

    fun openEntry(entryId: String?) {
        controls.update { it.copy(activeEntryId = entryId) }
    }

    fun setComposerVisible(visible: Boolean) {
        controls.update { it.copy(showComposer = visible) }
    }

    fun createEntry(
        title: String,
        body: String,
        tagsRaw: String,
        locationName: String,
        includeSamplePhoto: Boolean,
    ) {
        val cleanTitle = title.trim()
        val cleanBody = body.trim()
        if (cleanTitle.isEmpty() && cleanBody.isEmpty()) return

        val targetBook = controls.value.selectedBookId.takeIf { it != "all" } ?: "daily"
        val tags = tagsRaw.split(",").map { it.trim() }.filter { it.isNotEmpty() }
        val timeFmt = SimpleDateFormat("h:mm a", Locale.getDefault()).format(Date())
        val location = locationName.trim().takeIf { it.isNotEmpty() }?.let {
            EntryLocation(it, "Karnataka", 12.9716, 77.5946)
        }
        val media = if (includeSamplePhoto) {
            listOf(
                MediaAttachment(
                    id = "m-${System.currentTimeMillis()}",
                    type = MediaType.PHOTO,
                    caption = cleanTitle.ifEmpty { "Captured memory" },
                    artwork = ArtworkStyle.SPA_SUNSET,
                ),
            )
        } else {
            emptyList()
        }

        val newEntry = JournalEntry(
            id = "",
            journalId = targetBook,
            title = cleanTitle.ifEmpty { cleanBody.take(48) },
            body = cleanBody.ifEmpty { cleanTitle },
            date = JournalDate(2024, 6, 16),
            timeLabel = "$timeFmt IST",
            tags = tags,
            media = media,
            location = location,
        )
        viewModelScope.launch { repository.addEntry(newEntry) }
        controls.update { it.copy(showComposer = false) }
    }

    fun updateEntry(
        entryId: String,
        journalId: String,
        title: String,
        body: String,
        tagsRaw: String,
        locationName: String,
    ) {
        val existing = state.value.entries.firstOrNull { it.id == entryId } ?: return
        val cleanTitle = title.trim()
        val cleanBody = body.trim()
        if (cleanTitle.isEmpty() && cleanBody.isEmpty()) return

        val targetBook = journalId.takeIf { it.isNotBlank() && it != "all" } ?: existing.journalId
        val tags = tagsRaw.split(",").map { it.trim() }.filter { it.isNotEmpty() }
        val cleanLoc = locationName.trim()
        val location = if (cleanLoc.isEmpty()) {
            null
        } else if (existing.location != null && existing.location.placeName == cleanLoc) {
            existing.location
        } else {
            EntryLocation(
                placeName = cleanLoc,
                region = existing.location?.region ?: "Karnataka",
                latitude = existing.location?.latitude ?: 12.9716,
                longitude = existing.location?.longitude ?: 77.5946,
            )
        }

        val updated = existing.copy(
            journalId = targetBook,
            title = cleanTitle.ifEmpty { cleanBody.take(48) },
            body = cleanBody.ifEmpty { cleanTitle },
            tags = tags,
            location = location,
        )
        viewModelScope.launch { repository.updateEntry(updated) }
    }

    fun deleteEntry(entryId: String) {
        controls.update { if (it.activeEntryId == entryId) it.copy(activeEntryId = null) else it }
        viewModelScope.launch { repository.deleteEntry(entryId) }
    }
}
