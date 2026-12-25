package com.smruthijournal.journal

import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class JournalViewModelTest {

    @Test
    fun `seeded repository populates entries, media, and map clusters`() {
        val repo = InMemoryJournalRepository()
        val ui = JournalUiState(
            books = repo.books.value,
            selectedBookId = "all",
            entries = repo.entries.value,
        )

        assertTrue(ui.filteredEntries.size >= 16)
        assertTrue(ui.entriesByMonth.isNotEmpty())
        assertTrue(ui.filteredMedia.isNotEmpty())
        assertTrue(ui.mapClusters.isNotEmpty())
    }

    @Test
    fun `book filter isolates books journal`() {
        val repo = InMemoryJournalRepository()
        val ui = JournalUiState(
            books = repo.books.value,
            selectedBookId = "books",
            entries = repo.entries.value,
        )

        assertTrue(ui.filteredEntries.isNotEmpty())
        assertTrue(ui.filteredEntries.all { it.journalId == "books" })
    }

    @Test
    fun `search filters across title, body, tags, and location`() {
        val repo = InMemoryJournalRepository()
        val ui = JournalUiState(
            books = repo.books.value,
            selectedBookId = "all",
            searchQuery = "hampi",
            entries = repo.entries.value,
        )

        assertTrue(ui.filteredEntries.isNotEmpty())
        assertTrue(ui.filteredEntries.all { it.location?.placeName?.contains("Hampi", ignoreCase = true) == true })
    }

    @Test
    fun `media filter restricts attachments by type`() {
        val repo = InMemoryJournalRepository()
        val audioOnly = JournalUiState(
            books = repo.books.value,
            selectedBookId = "all",
            selectedMediaFilter = MediaFilter.AUDIO,
            entries = repo.entries.value,
        )

        assertTrue(audioOnly.filteredMedia.isNotEmpty())
        assertTrue(audioOnly.filteredMedia.all { it.attachment.type == MediaType.AUDIO })
    }

    @Test
    fun `adding entry updates repository stream`() = runBlocking {
        val repo = InMemoryJournalRepository()
        val before = repo.entries.value.size
        repo.addEntry(
            JournalEntry(
                id = "",
                journalId = "daily",
                title = "Evening reflection",
                body = "Peaceful day.",
                date = JournalDate(2024, 6, 16),
                timeLabel = "8:00 PM IST",
            ),
        )
        assertEquals(before + 1, repo.entries.value.size)
        assertEquals("Evening reflection", repo.entries.value.first().title)
    }
}
