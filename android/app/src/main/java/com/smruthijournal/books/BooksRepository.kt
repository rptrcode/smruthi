package com.smruthijournal.books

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

internal interface BooksRepository {
    val books: StateFlow<List<BookItem>>
    suspend fun refresh()
    suspend fun createBook(book: BookItem): BookItem
    suspend fun updateBook(book: BookItem): BookItem
    suspend fun deleteBook(bookId: String)
    suspend fun addNote(
        bookId: String,
        noteType: String,
        pageNumber: Int?,
        chapter: String,
        content: String,
    ): BookNote
    suspend fun deleteNote(bookId: String, noteId: String)
}

internal class InMemoryBooksRepository : BooksRepository {
    private val _books = MutableStateFlow<List<BookItem>>(emptyList())
    override val books: StateFlow<List<BookItem>> = _books.asStateFlow()

    override suspend fun refresh() = Unit

    override suspend fun createBook(book: BookItem): BookItem {
        val assigned = book.copy(id = "book-${UUID.randomUUID().toString().replace("-", "").take(10)}")
        _books.update { listOf(assigned) + it }
        return assigned
    }

    override suspend fun updateBook(book: BookItem): BookItem {
        _books.update { list -> list.map { if (it.id == book.id) book else it } }
        return book
    }

    override suspend fun deleteBook(bookId: String) {
        _books.update { list -> list.filterNot { it.id == bookId } }
    }

    override suspend fun addNote(
        bookId: String,
        noteType: String,
        pageNumber: Int?,
        chapter: String,
        content: String,
    ): BookNote {
        val note = BookNote(
            id = "bnote-${UUID.randomUUID().toString().replace("-", "").take(10)}",
            bookId = bookId,
            noteType = noteType,
            pageNumber = pageNumber,
            chapter = chapter,
            content = content,
        )
        _books.update { list ->
            list.map { b -> if (b.id == bookId) b.copy(notes = listOf(note) + b.notes) else b }
        }
        return note
    }

    override suspend fun deleteNote(bookId: String, noteId: String) {
        _books.update { list ->
            list.map { b ->
                if (b.id == bookId) b.copy(notes = b.notes.filterNot { it.id == noteId }) else b
            }
        }
    }
}

/** Offline-first FastAPI-backed books repository using SQLite cache + FIFO outbox. */
internal class RemoteBooksRepository(
    private val api: BooksApi,
    private val cache: CacheStore? = null,
    private val outbox: OutboxStore? = null,
    private val onLocalMutation: () -> Unit = {},
) : BooksRepository {
    private val _books = MutableStateFlow(loadCached())
    override val books: StateFlow<List<BookItem>> = _books.asStateFlow()

    private fun loadCached(): List<BookItem> {
        val raw = cache?.read(CacheKeys.BOOKS) ?: return emptyList()
        return runCatching {
            val arr = JSONArray(raw)
            List(arr.length()) { BooksApi.parseBook(arr.getJSONObject(it)) }
        }.getOrDefault(emptyList())
    }

    private fun persist(list: List<BookItem>) {
        val arr = JSONArray()
        list.forEach { arr.put(BooksApi.toBookJson(it)) }
        cache?.write(CacheKeys.BOOKS, arr.toString())
    }

    private fun computeProgress(book: BookItem): BookItem {
        val total = book.totalPages
        val pct = if (total != null && total > 0) ((book.currentPage * 100) / total).coerceIn(0, 100) else 0
        return book.copy(progressPercent = pct)
    }

    override suspend fun refresh() {
        if ((outbox?.count() ?: 0) > 0) return
        runCatching {
            val remote = api.fetchBooks()
            _books.value = remote
            withContext(Dispatchers.IO) { persist(remote) }
        }
    }

    override suspend fun createBook(book: BookItem): BookItem {
        val assigned = computeProgress(
            book.copy(
                id = book.id.takeIf { it.isNotBlank() }
                    ?: "book-${UUID.randomUUID().toString().replace("-", "").take(10)}",
            ),
        )
        _books.update { listOf(assigned) + it.filterNot { b -> b.id == assigned.id } }
        withContext(Dispatchers.IO) {
            persist(_books.value)
            outbox?.enqueue(
                method = "POST",
                path = "/api/books",
                bodyJson = BooksApi.toCreatePayload(assigned).toString(),
            )
        }
        if (outbox != null) {
            onLocalMutation()
        } else {
            runCatching { api.createBook(assigned) }
        }
        return assigned
    }

    override suspend fun updateBook(book: BookItem): BookItem {
        val updated = computeProgress(book)
        _books.update { list -> list.map { if (it.id == updated.id) updated else it } }
        withContext(Dispatchers.IO) {
            persist(_books.value)
            outbox?.enqueue(
                method = "PUT",
                path = "/api/books/${updated.id}",
                bodyJson = BooksApi.toUpdatePayload(updated).toString(),
            )
        }
        if (outbox != null) {
            onLocalMutation()
        } else {
            runCatching { api.updateBook(updated) }
        }
        return updated
    }

    override suspend fun deleteBook(bookId: String) {
        _books.update { list -> list.filterNot { it.id == bookId } }
        withContext(Dispatchers.IO) {
            persist(_books.value)
            outbox?.enqueue(method = "DELETE", path = "/api/books/$bookId")
        }
        if (outbox != null) {
            onLocalMutation()
        } else {
            runCatching { api.deleteBook(bookId) }
        }
    }

    override suspend fun addNote(
        bookId: String,
        noteType: String,
        pageNumber: Int?,
        chapter: String,
        content: String,
    ): BookNote {
        val note = BookNote(
            id = "bnote-${UUID.randomUUID().toString().replace("-", "").take(10)}",
            bookId = bookId,
            noteType = noteType,
            pageNumber = pageNumber,
            chapter = chapter,
            content = content,
        )
        _books.update { list ->
            list.map { b -> if (b.id == bookId) b.copy(notes = listOf(note) + b.notes) else b }
        }
        withContext(Dispatchers.IO) {
            persist(_books.value)
            outbox?.enqueue(
                method = "POST",
                path = "/api/books/$bookId/notes",
                bodyJson = BooksApi.toNoteCreatePayload(note.id, noteType, pageNumber, chapter, content).toString(),
            )
        }
        if (outbox != null) {
            onLocalMutation()
        } else {
            runCatching { api.addNote(bookId, noteType, pageNumber, chapter, content, note.id) }
        }
        return note
    }

    override suspend fun deleteNote(bookId: String, noteId: String) {
        _books.update { list ->
            list.map { b ->
                if (b.id == bookId) b.copy(notes = b.notes.filterNot { it.id == noteId }) else b
            }
        }
        withContext(Dispatchers.IO) {
            persist(_books.value)
            outbox?.enqueue(method = "DELETE", path = "/api/books/$bookId/notes/$noteId")
        }
        if (outbox != null) {
            onLocalMutation()
        } else {
            runCatching { api.deleteNote(bookId, noteId) }
        }
    }
}
