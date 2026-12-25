package com.smruthijournal.books

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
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
        val assigned = book.copy(id = "book-${UUID.randomUUID().toString().take(8)}")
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
            id = "note-${UUID.randomUUID().toString().take(8)}",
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

internal class RemoteBooksRepository(private val api: BooksApi) : BooksRepository {
    private val _books = MutableStateFlow<List<BookItem>>(emptyList())
    override val books: StateFlow<List<BookItem>> = _books.asStateFlow()

    override suspend fun refresh() {
        runCatching { _books.value = api.fetchBooks() }
    }

    override suspend fun createBook(book: BookItem): BookItem {
        val created = api.createBook(book)
        _books.update { listOf(created) + it }
        return created
    }

    override suspend fun updateBook(book: BookItem): BookItem {
        val updated = api.updateBook(book)
        _books.update { list -> list.map { if (it.id == updated.id) updated else it } }
        return updated
    }

    override suspend fun deleteBook(bookId: String) {
        runCatching {
            api.deleteBook(bookId)
            _books.update { list -> list.filterNot { it.id == bookId } }
        }
    }

    override suspend fun addNote(
        bookId: String,
        noteType: String,
        pageNumber: Int?,
        chapter: String,
        content: String,
    ): BookNote {
        val note = api.addNote(bookId, noteType, pageNumber, chapter, content)
        _books.update { list ->
            list.map { b -> if (b.id == bookId) b.copy(notes = listOf(note) + b.notes) else b }
        }
        return note
    }

    override suspend fun deleteNote(bookId: String, noteId: String) {
        runCatching {
            api.deleteNote(bookId, noteId)
            _books.update { list ->
                list.map { b ->
                    if (b.id == bookId) b.copy(notes = b.notes.filterNot { it.id == noteId }) else b
                }
            }
        }
    }
}
