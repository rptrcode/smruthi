package com.smruthijournal.core.offline

import com.smruthijournal.books.BookItem
import com.smruthijournal.books.BookNote
import com.smruthijournal.core.network.ApiHttpException
import com.smruthijournal.habits.HabitItem
import com.smruthijournal.journal.JournalDate
import com.smruthijournal.journal.JournalEntry
import com.smruthijournal.records.RecordItem
import com.smruthijournal.records.RecordType
import com.smruthijournal.search.LocalUniversalSearcher
import com.smruthijournal.search.SearchEntityType
import com.smruthijournal.tasks.TaskItem
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.IOException

private class FakeOutboxStore : OutboxStore {
    private var nextSeq = 1L
    private val ops = mutableListOf<OutboxOp>()

    override fun enqueue(method: String, path: String, bodyJson: String?): OutboxOp {
        val op = OutboxOp(seq = nextSeq++, method = method.uppercase(), path = path, bodyJson = bodyJson)
        ops += op
        return op
    }

    override fun listPending(): List<OutboxOp> = ops.sortedBy { it.seq }
    override fun count(): Int = ops.size
    override fun remove(opId: String) {
        ops.removeAll { it.opId == opId }
    }
}

class OfflineSyncTest {

    @Test
    fun outboxReplayer_preservesFifoOrderAndResumesAfterNetworkFailure() = runBlocking {
        val store = FakeOutboxStore()
        store.enqueue("POST", "/api/journal/entries", """{"id":"e-1"}""")
        store.enqueue("PUT", "/api/journal/entries/e-1", """{"title":"Updated"}""")
        store.enqueue("POST", "/api/tasks", """{"id":"task-1"}""")

        val executed = mutableListOf<String>()
        var failOnSecond = true

        val replayer = OutboxReplayer(store) { op ->
            if (failOnSecond && op.path == "/api/journal/entries/e-1") {
                throw IOException("Server offline")
            }
            executed += "${op.method} ${op.path}"
        }

        val firstRun = replayer.replayAll()
        assertEquals(1, firstRun.succeeded)
        assertEquals(2, firstRun.remaining)
        assertFalse(firstRun.authRequired)
        assertEquals(listOf("POST /api/journal/entries"), executed)

        // Server comes back online
        failOnSecond = false
        val secondRun = replayer.replayAll()
        assertEquals(2, secondRun.succeeded)
        assertEquals(0, secondRun.remaining)
        assertEquals(
            listOf(
                "POST /api/journal/entries",
                "PUT /api/journal/entries/e-1",
                "POST /api/tasks",
            ),
            executed,
        )
    }

    @Test
    fun outboxReplayer_pausesOn401AndDropsAlreadyDeleted404() = runBlocking {
        val store = FakeOutboxStore()
        store.enqueue("DELETE", "/api/tasks/gone-1", null)
        store.enqueue("POST", "/api/habits", """{"id":"hab-1"}""")

        val replayer = OutboxReplayer(store) { op ->
            when (op.path) {
                "/api/tasks/gone-1" -> throw ApiHttpException(404)
                "/api/habits" -> throw ApiHttpException(401)
            }
        }

        val result = replayer.replayAll()
        assertEquals(1, result.succeeded)
        assertEquals(1, result.remaining)
        assertTrue(result.authRequired)
        assertEquals("/api/habits", store.listPending().single().path)
    }

    @Test
    fun localUniversalSearcher_searchesAllCachedEntitiesOffline() {
        val searcher = LocalUniversalSearcher(
            getJournalEntries = {
                listOf(
                    JournalEntry(
                        id = "e-1",
                        journalId = "daily",
                        title = "Coffee at Chikmagalur",
                        body = "Fresh filter coffee in the hills",
                        date = JournalDate(2026, 12, 26),
                        timeLabel = "08:00 AM",
                        tags = listOf("travel"),
                    ),
                )
            },
            getRecords = {
                listOf(
                    RecordItem(
                        id = "rec-1",
                        recordType = RecordType.ITEM,
                        title = "Coffee Grinder",
                        locationOrStorage = "Kitchen shelf",
                    ),
                )
            },
            getBooks = {
                listOf(
                    BookItem(
                        id = "book-1",
                        title = "World Atlas of Coffee",
                        author = "James Hoffmann",
                        notes = listOf(
                            BookNote(
                                id = "bnote-1",
                                bookId = "book-1",
                                noteType = "quote",
                                content = "Coffee extraction basics",
                            ),
                        ),
                    ),
                )
            },
            getTasks = {
                listOf(TaskItem(id = "task-1", title = "Buy coffee beans"))
            },
            getHabits = {
                listOf(HabitItem(id = "hab-1", name = "No coffee after 4pm"))
            },
        )

        val all = searcher.search("coffee")
        assertEquals(6, all.total)
        assertTrue(all.groups.containsKey(SearchEntityType.JOURNAL))
        assertTrue(all.groups.containsKey(SearchEntityType.RECORD))
        assertTrue(all.groups.containsKey(SearchEntityType.BOOK))
        assertTrue(all.groups.containsKey(SearchEntityType.BOOK_NOTE))
        assertTrue(all.groups.containsKey(SearchEntityType.TASK))
        assertTrue(all.groups.containsKey(SearchEntityType.HABIT))

        val onlyBooks = searcher.search("coffee", selectedType = SearchEntityType.BOOK)
        assertEquals(1, onlyBooks.total)
        assertEquals("book-1", onlyBooks.groups[SearchEntityType.BOOK]?.single()?.id)
    }
}
