package com.smruthijournal.books

import com.smruthijournal.core.network.ApiClient
import org.json.JSONArray
import org.json.JSONObject

/** Typed API client and JSON codec for Smruthi's Book & Reading Tracker (/api/books) endpoints. */
internal class BooksApi(private val client: ApiClient) {
    suspend fun fetchBooks(): List<BookItem> {
        val arr = client.getJsonArray("/api/books")
        return List(arr.length()) { parseBook(arr.getJSONObject(it)) }
    }

    suspend fun createBook(book: BookItem): BookItem =
        parseBook(client.postJson("/api/books", toCreatePayload(book)))

    suspend fun updateBook(book: BookItem): BookItem =
        parseBook(client.putJson("/api/books/${book.id}", toUpdatePayload(book)))

    suspend fun deleteBook(bookId: String) {
        client.delete("/api/books/$bookId")
    }

    suspend fun addNote(
        bookId: String,
        noteType: String,
        pageNumber: Int?,
        chapter: String,
        content: String,
        noteId: String? = null,
    ): BookNote {
        val payload = toNoteCreatePayload(noteId, noteType, pageNumber, chapter, content)
        return parseNote(client.postJson("/api/books/$bookId/notes", payload))
    }

    suspend fun deleteNote(bookId: String, noteId: String) {
        client.delete("/api/books/$bookId/notes/$noteId")
    }

    companion object {
        fun toCreatePayload(book: BookItem): JSONObject = toUpdatePayload(book).apply {
            if (book.id.isNotBlank()) put("id", book.id)
        }

        fun toUpdatePayload(book: BookItem): JSONObject = JSONObject().apply {
            put("title", book.title)
            put("author", book.author)
            put("isbn", book.isbn)
            put("format", book.format.apiValue)
            put("language", book.language)
            put("status", book.status.apiValue)
            put("total_pages", book.totalPages ?: JSONObject.NULL)
            put("current_page", book.currentPage)
            put("rating", book.rating ?: JSONObject.NULL)
            put("started_on", book.startedOn ?: JSONObject.NULL)
            put("finished_on", book.finishedOn ?: JSONObject.NULL)
            put("lent_to", book.lentTo)
            put("lent_on", book.lentOn ?: JSONObject.NULL)
            put("shelf_location", book.shelfLocation)
            put("tags", JSONArray(book.tags))
            put("review", book.review)
        }

        fun toNoteCreatePayload(
            noteId: String?,
            noteType: String,
            pageNumber: Int?,
            chapter: String,
            content: String,
        ): JSONObject = JSONObject().apply {
            if (!noteId.isNullOrBlank()) put("id", noteId)
            put("note_type", noteType)
            put("page_number", pageNumber ?: JSONObject.NULL)
            put("chapter", chapter)
            put("content", content)
        }

        fun toNoteJson(note: BookNote): JSONObject = JSONObject().apply {
            put("id", note.id)
            put("book_id", note.bookId)
            put("note_type", note.noteType)
            put("page_number", note.pageNumber ?: JSONObject.NULL)
            put("chapter", note.chapter)
            put("content", note.content)
            put("created_at", note.createdAt)
        }

        fun toBookJson(book: BookItem): JSONObject = toCreatePayload(book).apply {
            put("id", book.id)
            put("progress_percent", book.progressPercent)
            val notesArr = JSONArray()
            book.notes.forEach { notesArr.put(toNoteJson(it)) }
            put("notes", notesArr)
        }

        fun parseNote(obj: JSONObject): BookNote = BookNote(
            id = obj.getString("id"),
            bookId = obj.optString("book_id", ""),
            noteType = obj.optString("note_type", "quote"),
            pageNumber = if (obj.isNull("page_number")) null else obj.optInt("page_number"),
            chapter = obj.optString("chapter", ""),
            content = obj.optString("content", ""),
            createdAt = obj.optString("created_at", ""),
        )

        fun parseBook(obj: JSONObject): BookItem {
            val tagsArr = obj.optJSONArray("tags") ?: JSONArray()
            val tags = List(tagsArr.length()) { tagsArr.getString(it) }
            val notesArr = obj.optJSONArray("notes") ?: JSONArray()
            val notes = List(notesArr.length()) { parseNote(notesArr.getJSONObject(it)) }
            return BookItem(
                id = obj.getString("id"),
                title = obj.getString("title"),
                author = obj.optString("author", ""),
                isbn = obj.optString("isbn", ""),
                format = BookFormat.fromApi(obj.optString("format", "physical")),
                language = obj.optString("language", "English"),
                status = BookStatus.fromApi(obj.optString("status", "to_read")),
                totalPages = if (obj.isNull("total_pages")) null else obj.optInt("total_pages"),
                currentPage = obj.optInt("current_page", 0),
                progressPercent = obj.optInt("progress_percent", 0),
                rating = if (obj.isNull("rating")) null else obj.optInt("rating"),
                startedOn = if (obj.isNull("started_on")) null else obj.optString("started_on").takeIf { it.isNotBlank() },
                finishedOn = if (obj.isNull("finished_on")) null else obj.optString("finished_on").takeIf { it.isNotBlank() },
                lentTo = obj.optString("lent_to", ""),
                lentOn = if (obj.isNull("lent_on")) null else obj.optString("lent_on").takeIf { it.isNotBlank() },
                shelfLocation = obj.optString("shelf_location", ""),
                tags = tags,
                review = obj.optString("review", ""),
                notes = notes,
            )
        }
    }
}
