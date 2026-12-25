package com.smruthijournal.books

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

internal data class BooksUiState(
    val books: List<BookItem> = emptyList(),
    val selectedStatus: BookStatus? = null, // null = All
    val lentOnly: Boolean = false,
    val isSearchActive: Boolean = false,
    val searchQuery: String = "",
    val activeBook: BookItem? = null,
    val showComposer: Boolean = false,
) {
    val readingNowCount: Int get() = books.count { it.status == BookStatus.READING }
    val finishedThisYearCount: Int
        get() {
            val yearPrefix = currentIsoDate().take(5) // "YYYY-"
            return books.count {
                it.status == BookStatus.FINISHED && (it.finishedOn?.startsWith(yearPrefix) == true)
            }
        }
    val lentOutCount: Int get() = books.count { it.lentTo.isNotBlank() }

    val filteredBooks: List<BookItem>
        get() {
            val q = searchQuery.trim().lowercase()
            return books
                .asSequence()
                .filter { !lentOnly || it.lentTo.isNotBlank() }
                .filter { selectedStatus == null || it.status == selectedStatus }
                .filter { b ->
                    if (q.isEmpty()) true
                    else b.title.lowercase().contains(q) ||
                        b.author.lowercase().contains(q) ||
                        b.shelfLocation.lowercase().contains(q) ||
                        b.lentTo.lowercase().contains(q) ||
                        b.review.lowercase().contains(q) ||
                        b.tags.any { it.lowercase().contains(q) }
                }
                .toList()
        }

    fun countFor(status: BookStatus): Int = books.count { it.status == status }
}

internal class BooksViewModel(
    private val repository: BooksRepository = InMemoryBooksRepository(),
) : ViewModel() {

    private data class Controls(
        val selectedStatus: BookStatus? = null,
        val lentOnly: Boolean = false,
        val isSearchActive: Boolean = false,
        val searchQuery: String = "",
        val activeBookId: String? = null,
        val showComposer: Boolean = false,
    )

    private val controls = MutableStateFlow(Controls())

    val state: StateFlow<BooksUiState> = combine(repository.books, controls) { books, ctrl ->
        BooksUiState(
            books = books,
            selectedStatus = ctrl.selectedStatus,
            lentOnly = ctrl.lentOnly,
            isSearchActive = ctrl.isSearchActive,
            searchQuery = ctrl.searchQuery,
            activeBook = ctrl.activeBookId?.let { id -> books.firstOrNull { it.id == id } },
            showComposer = ctrl.showComposer,
        )
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), BooksUiState())

    init {
        refresh()
    }

    fun refresh() {
        viewModelScope.launch { repository.refresh() }
    }

    fun selectStatus(status: BookStatus?) {
        controls.update { it.copy(selectedStatus = status, lentOnly = false) }
    }

    fun toggleLentOnly() {
        controls.update { it.copy(selectedStatus = null, lentOnly = !it.lentOnly) }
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

    fun openBook(bookId: String?) {
        controls.update { it.copy(activeBookId = bookId) }
    }

    fun setComposerVisible(visible: Boolean) {
        controls.update { it.copy(showComposer = visible) }
    }

    fun createBook(
        title: String,
        author: String,
        format: BookFormat,
        language: String,
        status: BookStatus,
        totalPages: Int?,
        currentPage: Int,
        rating: Int?,
        shelfLocation: String,
        lentTo: String,
        tagsRaw: String,
        review: String,
    ) {
        val cleanTitle = title.trim()
        if (cleanTitle.isEmpty()) return
        val tags = tagsRaw.split(",").map { it.trim() }.filter { it.isNotEmpty() }
        val book = BookItem(
            id = "",
            title = cleanTitle,
            author = author.trim(),
            format = format,
            language = language.trim().ifEmpty { "English" },
            status = status,
            totalPages = totalPages,
            currentPage = currentPage.coerceAtLeast(0),
            rating = rating,
            shelfLocation = shelfLocation.trim(),
            lentTo = lentTo.trim(),
            tags = tags,
            review = review.trim(),
        )
        viewModelScope.launch {
            runCatching { repository.createBook(book) }
            controls.update { it.copy(showComposer = false) }
        }
    }

    fun updateBook(updated: BookItem) {
        viewModelScope.launch { runCatching { repository.updateBook(updated) } }
    }

    fun updateProgress(bookId: String, nextPage: Int) {
        val existing = state.value.books.firstOrNull { it.id == bookId } ?: return
        val clamped = nextPage.coerceAtLeast(0).let { p ->
            existing.totalPages?.let { total -> p.coerceAtMost(total) } ?: p
        }
        val nextStatus = if (existing.status == BookStatus.TO_READ || existing.status == BookStatus.WISHLIST) {
            BookStatus.READING
        } else {
            existing.status
        }
        updateBook(existing.copy(currentPage = clamped, status = nextStatus))
    }

    fun markFinished(bookId: String) {
        val existing = state.value.books.firstOrNull { it.id == bookId } ?: return
        updateBook(
            existing.copy(
                status = BookStatus.FINISHED,
                currentPage = existing.totalPages ?: existing.currentPage,
            ),
        )
    }

    fun deleteBook(bookId: String) {
        viewModelScope.launch {
            repository.deleteBook(bookId)
            controls.update { if (it.activeBookId == bookId) it.copy(activeBookId = null) else it }
        }
    }

    fun addNote(
        bookId: String,
        noteType: String,
        pageNumber: Int?,
        chapter: String,
        content: String,
    ) {
        val clean = content.trim()
        if (clean.isEmpty()) return
        viewModelScope.launch {
            runCatching {
                repository.addNote(
                    bookId = bookId,
                    noteType = noteType,
                    pageNumber = pageNumber,
                    chapter = chapter.trim(),
                    content = clean,
                )
            }
        }
    }

    fun deleteNote(bookId: String, noteId: String) {
        viewModelScope.launch {
            repository.deleteNote(bookId, noteId)
        }
    }
}
