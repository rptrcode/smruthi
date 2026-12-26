package com.smruthijournal.search

internal enum class SearchEntityType(val apiValue: String, val label: String) {
    JOURNAL("journal", "Journal"),
    RECORD("record", "Records"),
    BOOK("book", "Books"),
    BOOK_NOTE("book_note", "Book Notes"),
    TASK("task", "Tasks"),
    HABIT("habit", "Habits");

    companion object {
        fun fromApi(raw: String): SearchEntityType =
            entries.firstOrNull { it.apiValue == raw } ?: JOURNAL
    }
}

internal data class SearchHit(
    val id: String,
    val entityType: SearchEntityType,
    val title: String,
    val subtitle: String = "",
    val snippet: String = "",
    val badge: String = "",
    val parentId: String? = null,
)

internal data class UniversalSearchResult(
    val query: String = "",
    val total: Int = 0,
    val groups: Map<SearchEntityType, List<SearchHit>> = emptyMap(),
)
