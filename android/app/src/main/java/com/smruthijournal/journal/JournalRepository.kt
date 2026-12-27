package com.smruthijournal.journal

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import java.util.concurrent.atomic.AtomicInteger

/** Repository contract designed to swap cleanly to FastAPI once the backend is added. */
internal interface JournalRepository {
    val books: StateFlow<List<JournalBook>>
    val entries: StateFlow<List<JournalEntry>>
    val syncStatus: StateFlow<BackendSyncStatus>
    suspend fun refresh()
    suspend fun addEntry(entry: JournalEntry)
    suspend fun updateEntry(entry: JournalEntry)
    suspend fun deleteEntry(entryId: String)
    suspend fun restoreEntry(entryId: String)
}

internal class InMemoryJournalRepository : JournalRepository {
    private val nextId = AtomicInteger(100)

    private val _books = MutableStateFlow(
        listOf(
            JournalBook("all", "All Journals", "Every memory in one stream"),
            JournalBook("daily", "Daily Journal", "Reflections, gratitude & milestones"),
            JournalBook("books", "Books", "Reading notes & highlights"),
        ),
    )
    override val books: StateFlow<List<JournalBook>> = _books.asStateFlow()

    private val _entries = MutableStateFlow(seedEntries())
    override val entries: StateFlow<List<JournalEntry>> = _entries.asStateFlow()

    private val _syncStatus = MutableStateFlow(
        BackendSyncStatus(connected = false, baseUrl = "", message = "In-memory sample data"),
    )
    override val syncStatus: StateFlow<BackendSyncStatus> = _syncStatus.asStateFlow()

    override suspend fun refresh() = Unit

    override suspend fun addEntry(entry: JournalEntry) {
        val assigned = if (entry.id.isBlank()) entry.copy(id = "e-${nextId.incrementAndGet()}") else entry
        _entries.update { listOf(assigned) + it }
    }

    override suspend fun updateEntry(entry: JournalEntry) {
        _entries.update { list -> list.map { if (it.id == entry.id) entry else it } }
    }

    override suspend fun deleteEntry(entryId: String) {
        updateTrashState(entryId, System.currentTimeMillis())
    }

    override suspend fun restoreEntry(entryId: String) {
        updateTrashState(entryId, null)
    }

    private fun updateTrashState(entryId: String, trashedAtMs: Long?) {
        _entries.update { entries ->
            entries.map { if (it.id == entryId) it.copy(trashedAtMs = trashedAtMs) else it }
        }
    }

    companion object {
        private val BENGALURU = EntryLocation("Indiranagar, Bengaluru", "Karnataka", 12.9716, 77.5946)
        private val MYSURU = EntryLocation("Chamundi Hills, Mysuru", "Karnataka", 12.2958, 76.6394)
        private val COORG = EntryLocation("Madikeri, Coorg", "Karnataka", 12.4244, 75.7382)
        private val CHIKMAGALUR = EntryLocation("Mullayanagiri, Chikmagalur", "Karnataka", 13.3161, 75.7720)
        private val HAMPI = EntryLocation("Vittala Temple, Hampi", "Karnataka", 15.3350, 76.4600)
        private val GOKARNA = EntryLocation("Om Beach, Gokarna", "Karnataka", 14.5479, 74.3188)

        private fun seedEntries(): List<JournalEntry> = listOf(
            JournalEntry(
                id = "e-1",
                journalId = "daily",
                title = "Today was all about self-care.",
                body = "Took a quiet afternoon break, went for a long walk under the rain trees, and treated myself to filter coffee. It's so important to slow down and recharge.",
                date = JournalDate(2024, 6, 15),
                timeLabel = "2:44 PM IST",
                tags = listOf("self-care", "weekend"),
                media = listOf(
                    MediaAttachment("m-1", MediaType.PHOTO, "Poolside sunset", ArtworkStyle.SPA_SUNSET),
                ),
                location = COORG,
            ),
            JournalEntry(
                id = "e-2",
                journalId = "daily",
                title = "Celebrated a big project win at work today with the team.",
                body = "It's so important to stop and celebrate these milestones after weeks of focused architecture work. Dinner together made it memorable.",
                date = JournalDate(2024, 6, 14),
                timeLabel = "2:44 PM IST",
                tags = listOf("work", "milestone"),
                location = BENGALURU,
            ),
            JournalEntry(
                id = "e-3",
                journalId = "daily",
                title = "Sat down today to set some personal goals for the next six months.",
                body = "From advancing in my career to improving my physical consistency and reading two books a month. Keeping the plan small and repeatable.",
                date = JournalDate(2024, 6, 10),
                timeLabel = "2:44 PM IST",
                tags = listOf("goals", "planning"),
                media = listOf(
                    MediaAttachment("m-2", MediaType.PDF, "6-Month Plan.pdf", ArtworkStyle.DOC_SLATE, "4 pages"),
                ),
                location = BENGALURU,
            ),
            JournalEntry(
                id = "e-4",
                journalId = "daily",
                title = "Today I spent some time just lounging with a book in my backyard.",
                body = "The weather was perfect—cool breeze after the drizzle, birds chirping, and zero notifications for two straight hours.",
                date = JournalDate(2024, 6, 9),
                timeLabel = "2:43 PM IST",
                tags = listOf("reading", "calm"),
                location = BENGALURU,
            ),
            JournalEntry(
                id = "e-5",
                journalId = "daily",
                title = "Change is on the horizon with a new learning direction.",
                body = "While big shifts can feel daunting, I'm trying to embrace curiosity and build one small habit at a time.",
                date = JournalDate(2024, 6, 8),
                timeLabel = "2:43 PM IST",
                tags = listOf("reflection"),
                media = listOf(
                    MediaAttachment("m-3", MediaType.AUDIO, "Morning Voice Memo", ArtworkStyle.VOICE_WAVE, "02:14"),
                ),
                location = MYSURU,
            ),
            JournalEntry(
                id = "e-6",
                journalId = "daily",
                title = "Had a long conversation with my sister today about where we're headed.",
                body = "It's these deep, honest talks that reinforce how important family grounding is whenever life gets busy.",
                date = JournalDate(2024, 6, 7),
                timeLabel = "2:43 PM IST",
                tags = listOf("family", "gratitude"),
                location = MYSURU,
            ),
            JournalEntry(
                id = "e-7",
                journalId = "daily",
                title = "Dived into a documentary about underwater ecosystems tonight.",
                body = "It's fascinating to learn about the complexities of coral reefs and bioluminescence in the deep ocean.",
                date = JournalDate(2024, 6, 6),
                timeLabel = "2:42 PM IST",
                tags = listOf("learning", "nature"),
                media = listOf(
                    MediaAttachment("m-4", MediaType.VIDEO, "Reef Clip Notes", ArtworkStyle.BOOK_AQUA, "01:08"),
                ),
                location = BENGALURU,
            ),
            JournalEntry(
                id = "e-8",
                journalId = "daily",
                title = "Early morning hike above the mist.",
                body = "Caught the sunrise over the ridge before the clouds rolled in. Fresh mountain air resets everything.",
                date = JournalDate(2024, 6, 1),
                timeLabel = "7:15 AM IST",
                tags = listOf("travel", "hike"),
                media = listOf(
                    MediaAttachment("m-5", MediaType.PHOTO, "Sunrise Ridge", ArtworkStyle.MOUNTAIN_MIST),
                ),
                location = CHIKMAGALUR,
            ),
            JournalEntry(
                id = "e-9",
                journalId = "daily",
                title = "Evening coffee & gratitude check-in.",
                body = "Three simple wins today: finished my morning run, cooked dinner from scratch, and called parents.",
                date = JournalDate(2024, 6, 19),
                timeLabel = "8:10 PM IST",
                tags = listOf("gratitude"),
                location = BENGALURU,
            ),
            JournalEntry(
                id = "e-10",
                journalId = "daily",
                title = "Solstice walk by the lake.",
                body = "Golden hour light reflected off the water. Captured a quick voice reflection while walking back.",
                date = JournalDate(2024, 6, 21),
                timeLabel = "6:35 PM IST",
                tags = listOf("walk", "evening"),
                media = listOf(
                    MediaAttachment("m-6", MediaType.AUDIO, "Lake Walk Note", ArtworkStyle.VOICE_WAVE, "01:42"),
                ),
                location = BENGALURU,
            ),
            JournalEntry(
                id = "e-11",
                journalId = "books",
                title = "The Phoenix Project",
                body = "Key takeaway: visualize work in progress and protect bottlenecks before optimizing downstream teams.",
                date = JournalDate(2024, 6, 3),
                timeLabel = "9:15 PM IST",
                tags = listOf("books", "engineering"),
                media = listOf(
                    MediaAttachment("m-7", MediaType.PHOTO, "The Phoenix Project", ArtworkStyle.BOOK_INDIGO),
                ),
                location = BENGALURU,
            ),
            JournalEntry(
                id = "e-12",
                journalId = "books",
                title = "The Lean Startup",
                body = "Build-Measure-Learn works best when every experiment has a clear learning hypothesis up front.",
                date = JournalDate(2024, 5, 24),
                timeLabel = "10:05 PM IST",
                tags = listOf("books", "product"),
                media = listOf(
                    MediaAttachment("m-8", MediaType.PHOTO, "The Lean Startup", ArtworkStyle.BOOK_AQUA),
                ),
                location = BENGALURU,
            ),
            JournalEntry(
                id = "e-13",
                journalId = "books",
                title = "Don't Make Me Think",
                body = "Clarity beats cleverness every single time. Users scan; they rarely read instructions.",
                date = JournalDate(2024, 5, 15),
                timeLabel = "8:40 PM IST",
                tags = listOf("books", "design"),
                media = listOf(
                    MediaAttachment("m-9", MediaType.PHOTO, "Don't Make Me Think", ArtworkStyle.BOOK_ROSE),
                ),
                location = HAMPI,
            ),
            JournalEntry(
                id = "e-14",
                journalId = "books",
                title = "Hooked — Building Habit-Forming Products",
                body = "Trigger, Action, Variable Reward, Investment. Useful lens for building positive daily habit loops too.",
                date = JournalDate(2024, 5, 1),
                timeLabel = "9:00 PM IST",
                tags = listOf("books", "habits"),
                media = listOf(
                    MediaAttachment("m-10", MediaType.PHOTO, "Hooked", ArtworkStyle.BOOK_AMBER),
                ),
                location = GOKARNA,
            ),
            JournalEntry(
                id = "e-15",
                journalId = "books",
                title = "Sprint — Solve Big Problems in Five Days",
                body = "Sketch competing ideas quietly before debating—gives introverts and deep thinkers equal voice.",
                date = JournalDate(2024, 4, 22),
                timeLabel = "7:50 PM IST",
                tags = listOf("books", "design"),
                media = listOf(
                    MediaAttachment("m-11", MediaType.PHOTO, "Sprint", ArtworkStyle.BOOK_EMERALD),
                ),
                location = COORG,
            ),
            JournalEntry(
                id = "e-16",
                journalId = "books",
                title = "Measure What Matters",
                body = "Objectives are the what; Key Results are the how. Keep OKRs crisp and review weekly.",
                date = JournalDate(2024, 4, 5),
                timeLabel = "8:20 PM IST",
                tags = listOf("books", "goals"),
                media = listOf(
                    MediaAttachment("m-12", MediaType.PHOTO, "Measure What Matters", ArtworkStyle.FOREST_TRAIL),
                ),
                location = HAMPI,
            ),
        )
    }
}
