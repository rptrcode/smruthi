package com.smruthijournal.journal

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.smruthijournal.media.MediaUiState
import com.smruthijournal.media.UploadedAttachment
import kotlinx.coroutines.Job
import kotlinx.coroutines.CancellationException
import android.util.Log
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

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
    val composerLocationLabel: String = "",
    val composerLocationPending: Boolean = false,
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
                .filter { it.trashedAtMs == null }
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

    val trashedEntries: List<JournalEntry>
        get() = entries.filter { it.trashedAtMs != null }.sortedByDescending { it.trashedAtMs }

    val calendarToday = JournalDate.today()

    val calendarEntriesByDate: Map<JournalDate, List<JournalEntry>>
        get() = filteredEntries.groupBy { it.date }

    fun calendarPhotos(media: MediaUiState): Map<JournalDate, UploadedAttachment> =
        calendarEntriesByDate.mapNotNull { (date, entries) ->
            entries.firstNotNullOfOrNull { entry ->
                media.attachmentsFor("journal_entry", entry.id).firstOrNull { it.mediaType == "PHOTO" }
            }?.let { date to it }
        }.toMap()

    val calendarMonths: List<YearMonthKey>
        get() {
            val current = calendarToday.yearMonthKey()
            return listOf(current) + entriesByMonth.map { it.first }.filterNot { it == current }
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

    fun filteredMedia(media: MediaUiState): List<MediaGridItem> {
        val typeFilter = selectedMediaFilter.type
        val items = filteredEntries.flatMap { entry ->
            val embedded = entry.media.map { MediaGridItem(entry, it) }
            val uploaded = media.attachmentsFor("journal_entry", entry.id)
                .filter { it.mediaType == "PHOTO" }
                .map { attachment ->
                    MediaGridItem(
                        entry = entry,
                        attachment = MediaAttachment(
                            id = attachment.id,
                            type = MediaType.PHOTO,
                            caption = attachment.caption.ifBlank { attachment.originalFilename },
                            artwork = ArtworkStyle.SPA_SUNSET,
                        ),
                        preview = media.previewsByAttachmentId[attachment.id],
                    )
                }
            embedded + uploaded
        }
        return items.filter { typeFilter == null || it.attachment.type == typeFilter }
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
    private val repository: JournalRepository,
    private val detectLocation: suspend () -> EntryLocation?,
    private val findCities: suspend (String) -> List<EntryLocation>,
) : ViewModel() {

    private val _citySearch = MutableStateFlow(CitySearchUiState())
    val citySearch: StateFlow<CitySearchUiState> = _citySearch
    private var citySearchJob: Job? = null

    fun searchCities(query: String) {
        citySearchJob?.cancel()
        val clean = query.trim()
        if (clean.length < 2) {
            _citySearch.value = CitySearchUiState(message = "Enter at least two characters.")
            return
        }
        citySearchJob = viewModelScope.launch {
            _citySearch.value = CitySearchUiState(busy = true, message = "Searching…")
            try {
                val results = findCities(clean)
                _citySearch.value = CitySearchUiState(results, message = if (results.isEmpty()) "No cities found. Try a different spelling." else "Select a city below.")
            } catch (error: CancellationException) {
                throw error
            } catch (error: Exception) {
                Log.w("SmruthiJournal", "City search failed", error)
                _citySearch.value = CitySearchUiState(message = "City search unavailable. Check your connection and try again.")
            }
        }
    }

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
        val composerLocation: EntryLocation? = null,
        val composerLocationLabel: String = "",
        val composerLocationPending: Boolean = false,
        val showBookSwitcher: Boolean = false,
    )

    private val controls = MutableStateFlow(LocalControls())
    private var locationJob: Job? = null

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
            composerLocationLabel = ctrl.composerLocationLabel,
            composerLocationPending = ctrl.composerLocationPending,
            showBookSwitcher = ctrl.showBookSwitcher,
            syncStatus = syncStatus,
        )
        ui.copy(
            selectedCluster = ctrl.selectedClusterId?.let { id -> ui.mapClusters.firstOrNull { it.id == id } },
            activeEntry = ctrl.activeEntryId?.let { id -> entries.firstOrNull { it.id == id && it.trashedAtMs == null } },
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
        if (tab == JournalTab.TRASH) refreshFromBackend()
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
        val entries = date?.let { state.value.calendarEntriesByDate[it] }.orEmpty()
        controls.update { current ->
            when (entries.size) {
                0 -> current.copy(selectedCalendarDate = null)
                1 -> current.copy(selectedCalendarDate = null, activeEntryId = entries.single().id)
                else -> current.copy(selectedCalendarDate = date.takeUnless { it == current.selectedCalendarDate })
            }
        }
    }

    fun selectCluster(clusterId: String?) {
        controls.update { it.copy(selectedClusterId = clusterId) }
    }

    fun openEntry(entryId: String?) {
        citySearchJob?.cancel()
        _citySearch.value = CitySearchUiState()
        controls.update { it.copy(activeEntryId = entryId) }
    }

    fun setComposerVisible(visible: Boolean) {
        locationJob?.cancel()
        controls.update {
            it.copy(
                showComposer = visible,
                composerLocation = null,
                composerLocationLabel = if (visible) "Checking location permission…" else "",
                composerLocationPending = visible,
            )
        }
    }

    fun onLocationPermission(granted: Boolean) {
        if (!controls.value.composerLocationPending) return
        locationJob?.cancel()
        if (!granted) {
            controls.update {
                it.copy(composerLocationLabel = "Location permission unavailable", composerLocationPending = false)
            }
            return
        }
        controls.update { it.copy(composerLocationLabel = "Finding location…") }
        locationJob = viewModelScope.launch {
            val location = detectLocation()
            val label = location?.let { listOf(it.placeName, it.region).filter(String::isNotBlank).joinToString(", ") }
            controls.update {
                it.copy(
                    composerLocation = location,
                    composerLocationLabel = label ?: "Location unavailable",
                    composerLocationPending = false,
                )
            }
        }
    }

    fun skipLocation() {
        locationJob?.cancel()
        controls.update {
            it.copy(composerLocation = null, composerLocationLabel = "Location omitted", composerLocationPending = false)
        }
    }

    fun createEntry(
        title: String,
        body: String,
        tagsRaw: String,
        includeSamplePhoto: Boolean,
        scheduledAt: Long,
    ) {
        val cleanTitle = title.trim()
        val cleanBody = body.trim()
        if (cleanTitle.isEmpty() && cleanBody.isEmpty()) return

        val targetBook = controls.value.selectedBookId.takeIf { it != "all" } ?: "daily"
        val tags = tagsRaw.split(",").map { it.trim() }.filter { it.isNotEmpty() }
        val schedule = EntrySchedule(scheduledAt)
        val location = controls.value.composerLocation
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
            date = schedule.date,
            timeLabel = schedule.timeLabel,
            tags = tags,
            media = media,
            location = location,
        )
        viewModelScope.launch { repository.addEntry(newEntry) }
        setComposerVisible(false)
    }

    fun updateEntry(
        entryId: String,
        journalId: String,
        title: String,
        body: String,
        tagsRaw: String,
        location: EntryLocation?,
    ) {
        val existing = state.value.entries.firstOrNull { it.id == entryId } ?: return
        val cleanTitle = title.trim()
        val cleanBody = body.trim()
        if (cleanTitle.isEmpty() && cleanBody.isEmpty()) return

        val targetBook = journalId.takeIf { it.isNotBlank() && it != "all" } ?: existing.journalId
        val tags = tagsRaw.split(",").map { it.trim() }.filter { it.isNotEmpty() }

        val updated = existing.copy(
            journalId = targetBook,
            title = cleanTitle.ifEmpty { cleanBody.take(48) },
            body = cleanBody.ifEmpty { cleanTitle },
            tags = tags,
            location = location,
        )
        viewModelScope.launch { repository.updateEntry(updated) }
    }

    fun restoreEntry(entryId: String) {
        viewModelScope.launch { repository.restoreEntry(entryId) }
    }

    fun deleteEntry(entryId: String) {
        controls.update { if (it.activeEntryId == entryId) it.copy(activeEntryId = null) else it }
        viewModelScope.launch { repository.deleteEntry(entryId) }
    }
}
