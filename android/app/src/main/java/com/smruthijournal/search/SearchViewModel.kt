package com.smruthijournal.search

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.smruthijournal.books.BookItem
import com.smruthijournal.habits.HabitItem
import com.smruthijournal.journal.JournalEntry
import com.smruthijournal.records.RecordItem
import com.smruthijournal.tasks.TaskItem
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

internal data class UniversalSearchUiState(
    val isVisible: Boolean = false,
    val query: String = "",
    val selectedType: SearchEntityType? = null,
    val isLoading: Boolean = false,
    val error: String? = null,
    val result: UniversalSearchResult = UniversalSearchResult(),
)

/** Local offline search index over cached domain items. */
internal class LocalUniversalSearcher(
    private val getJournalEntries: () -> List<JournalEntry>,
    private val getRecords: () -> List<RecordItem>,
    private val getBooks: () -> List<BookItem>,
    private val getTasks: () -> List<TaskItem>,
    private val getHabits: () -> List<HabitItem>,
) {
    fun search(query: String, selectedType: SearchEntityType? = null, limit: Int = 8): UniversalSearchResult {
        val q = query.trim().lowercase()
        if (q.isEmpty()) return UniversalSearchResult(query = query)

        val groups = linkedMapOf<SearchEntityType, List<SearchHit>>()

        if (selectedType == null || selectedType == SearchEntityType.JOURNAL) {
            val hits = getJournalEntries()
                .filter { e ->
                    e.title.lowercase().contains(q) ||
                        e.body.lowercase().contains(q) ||
                        e.tags.any { it.lowercase().contains(q) } ||
                        (e.location?.placeName?.lowercase()?.contains(q) == true)
                }
                .take(limit)
                .map { e ->
                    SearchHit(
                        id = e.id,
                        entityType = SearchEntityType.JOURNAL,
                        title = e.title,
                        subtitle = "${e.date.year}-${e.date.month.toString().padStart(2, '0')}-${e.date.dayPadded()}",
                        snippet = e.body.take(120),
                        badge = e.journalId,
                    )
                }
            if (hits.isNotEmpty()) groups[SearchEntityType.JOURNAL] = hits
        }

        if (selectedType == null || selectedType == SearchEntityType.RECORD) {
            val hits = getRecords()
                .filter { r ->
                    r.title.lowercase().contains(q) ||
                        r.subtitle.lowercase().contains(q) ||
                        r.locationOrStorage.lowercase().contains(q) ||
                        r.notes.lowercase().contains(q) ||
                        r.tags.any { it.lowercase().contains(q) }
                }
                .take(limit)
                .map { r ->
                    SearchHit(
                        id = r.id,
                        entityType = SearchEntityType.RECORD,
                        title = r.title,
                        subtitle = r.subtitle.ifBlank { r.locationOrStorage },
                        snippet = r.notes.take(120),
                        badge = r.recordType.label,
                    )
                }
            if (hits.isNotEmpty()) groups[SearchEntityType.RECORD] = hits
        }

        if (selectedType == null || selectedType == SearchEntityType.BOOK) {
            val hits = getBooks()
                .filter { b ->
                    b.title.lowercase().contains(q) ||
                        b.author.lowercase().contains(q) ||
                        b.review.lowercase().contains(q) ||
                        b.shelfLocation.lowercase().contains(q) ||
                        b.tags.any { it.lowercase().contains(q) }
                }
                .take(limit)
                .map { b ->
                    SearchHit(
                        id = b.id,
                        entityType = SearchEntityType.BOOK,
                        title = b.title,
                        subtitle = b.author,
                        snippet = b.review.take(120),
                        badge = b.status.label,
                    )
                }
            if (hits.isNotEmpty()) groups[SearchEntityType.BOOK] = hits
        }

        if (selectedType == null || selectedType == SearchEntityType.BOOK_NOTE) {
            val hits = getBooks()
                .flatMap { book ->
                    book.notes
                        .filter { n ->
                            n.content.lowercase().contains(q) || n.chapter.lowercase().contains(q)
                        }
                        .map { n ->
                            SearchHit(
                                id = n.id,
                                entityType = SearchEntityType.BOOK_NOTE,
                                title = book.title,
                                subtitle = n.chapter.ifBlank { n.pageNumber?.let { "p. $it" } ?: n.noteType },
                                snippet = n.content.take(120),
                                badge = n.noteType,
                                parentId = book.id,
                            )
                        }
                }
                .take(limit)
            if (hits.isNotEmpty()) groups[SearchEntityType.BOOK_NOTE] = hits
        }

        if (selectedType == null || selectedType == SearchEntityType.TASK) {
            val hits = getTasks()
                .filter { t ->
                    t.title.lowercase().contains(q) ||
                        t.description.lowercase().contains(q) ||
                        t.subtasks.any { it.title.lowercase().contains(q) }
                }
                .take(limit)
                .map { t ->
                    SearchHit(
                        id = t.id,
                        entityType = SearchEntityType.TASK,
                        title = t.title,
                        subtitle = t.dueDate ?: "No due date",
                        snippet = t.description.take(120),
                        badge = "P${t.priority}",
                    )
                }
            if (hits.isNotEmpty()) groups[SearchEntityType.TASK] = hits
        }

        if (selectedType == null || selectedType == SearchEntityType.HABIT) {
            val hits = getHabits()
                .filter { h -> h.name.lowercase().contains(q) }
                .take(limit)
                .map { h ->
                    SearchHit(
                        id = h.id,
                        entityType = SearchEntityType.HABIT,
                        title = h.name,
                        subtitle = if (h.checkedToday) "Checked today" else "Not checked today",
                        badge = "Habit",
                    )
                }
            if (hits.isNotEmpty()) groups[SearchEntityType.HABIT] = hits
        }

        return UniversalSearchResult(
            query = query,
            total = groups.values.sumOf { it.size },
            groups = groups,
        )
    }
}

internal class SearchViewModel(
    private val api: SearchApi? = null,
    private val localSearcher: LocalUniversalSearcher? = null,
) : ViewModel() {

    private val _state = MutableStateFlow(UniversalSearchUiState())
    val state: StateFlow<UniversalSearchUiState> = _state.asStateFlow()

    private var searchJob: Job? = null

    fun setVisible(visible: Boolean) {
        _state.update {
            if (visible) it.copy(isVisible = true, error = null)
            else UniversalSearchUiState(isVisible = false)
        }
        if (!visible) searchJob?.cancel()
    }

    fun updateQuery(query: String) {
        _state.update { it.copy(query = query, error = null) }
        scheduleSearch()
    }

    fun selectType(type: SearchEntityType?) {
        _state.update { it.copy(selectedType = type, error = null) }
        scheduleSearch(immediate = true)
    }

    private fun scheduleSearch(immediate: Boolean = false) {
        searchJob?.cancel()
        val current = _state.value
        val cleaned = current.query.trim()
        if (cleaned.isEmpty()) {
            _state.update { it.copy(isLoading = false, result = UniversalSearchResult(), error = null) }
            return
        }
        searchJob = viewModelScope.launch {
            if (!immediate) delay(150)
            // Show instant local results immediately if available
            localSearcher?.let { searcher ->
                val localRes = searcher.search(cleaned, selectedType = _state.value.selectedType, limit = 8)
                _state.update { it.copy(result = localRes, error = null) }
            }
            val remote = api
            if (remote == null) {
                if (localSearcher == null) {
                    _state.update { it.copy(isLoading = false, error = "Backend not configured") }
                }
                return@launch
            }
            _state.update { it.copy(isLoading = localSearcher == null, error = null) }
            runCatching {
                remote.search(cleaned, selectedType = _state.value.selectedType, limit = 8)
            }.onSuccess { res ->
                _state.update { it.copy(isLoading = false, result = res, error = null) }
            }.onFailure { err ->
                if (localSearcher != null) {
                    // Keep offline local search results cleanly without error noise
                    _state.update { it.copy(isLoading = false, error = null) }
                } else {
                    _state.update {
                        it.copy(isLoading = false, error = err.message ?: "Search failed")
                    }
                }
            }
        }
    }
}
