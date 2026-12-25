package com.smruthijournal.books

internal enum class BookStatus(val apiValue: String, val label: String) {
    READING("reading", "Reading"),
    TO_READ("to_read", "To Read"),
    FINISHED("finished", "Finished"),
    WISHLIST("wishlist", "Wishlist"),
    PAUSED("paused", "Paused"),
    DNF("dnf", "DNF");

    companion object {
        fun fromApi(raw: String): BookStatus =
            entries.firstOrNull { it.apiValue == raw } ?: TO_READ
    }
}

internal enum class BookFormat(val apiValue: String, val label: String) {
    PHYSICAL("physical", "Physical"),
    EBOOK("ebook", "Ebook"),
    AUDIOBOOK("audiobook", "Audiobook");

    companion object {
        fun fromApi(raw: String): BookFormat =
            entries.firstOrNull { it.apiValue == raw } ?: PHYSICAL
    }
}

internal data class BookNote(
    val id: String,
    val bookId: String,
    val noteType: String = "quote",
    val pageNumber: Int? = null,
    val chapter: String = "",
    val content: String = "",
    val createdAt: String = "",
)

internal data class BookItem(
    val id: String,
    val title: String,
    val author: String = "",
    val isbn: String = "",
    val format: BookFormat = BookFormat.PHYSICAL,
    val language: String = "English",
    val status: BookStatus = BookStatus.TO_READ,
    val totalPages: Int? = null,
    val currentPage: Int = 0,
    val progressPercent: Int = 0,
    val rating: Int? = null,
    val startedOn: String? = null,
    val finishedOn: String? = null,
    val lentTo: String = "",
    val lentOn: String? = null,
    val shelfLocation: String = "",
    val tags: List<String> = emptyList(),
    val review: String = "",
    val notes: List<BookNote> = emptyList(),
) {
    val computedProgressPercent: Int
        get() = when {
            status == BookStatus.FINISHED -> 100
            totalPages != null && totalPages > 0 -> ((currentPage * 100) / totalPages).coerceIn(0, 100)
            else -> progressPercent.coerceIn(0, 100)
        }
}
