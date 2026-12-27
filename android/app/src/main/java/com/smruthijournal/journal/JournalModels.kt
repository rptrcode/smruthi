package com.smruthijournal.journal

import androidx.compose.ui.graphics.ImageBitmap
import java.util.Calendar

/** Lightweight API-24-safe date value object (avoids java.time desugaring requirements). */
internal data class JournalDate(
    val year: Int,
    val month: Int, // 1..12
    val day: Int,   // 1..31
) : Comparable<JournalDate> {
    override fun compareTo(other: JournalDate): Int {
        if (year != other.year) return year.compareTo(other.year)
        if (month != other.month) return month.compareTo(other.month)
        return day.compareTo(other.day)
    }

    fun dayOfWeekShort(): String {
        val cal = Calendar.getInstance().apply { set(year, month - 1, day) }
        return when (cal.get(Calendar.DAY_OF_WEEK)) {
            Calendar.SUNDAY -> "SUN"
            Calendar.MONDAY -> "MON"
            Calendar.TUESDAY -> "TUE"
            Calendar.WEDNESDAY -> "WED"
            Calendar.THURSDAY -> "THU"
            Calendar.FRIDAY -> "FRI"
            else -> "SAT"
        }
    }

    fun monthName(): String = MONTH_NAMES[(month - 1).coerceIn(0, 11)]

    fun monthYearLabel(): String = "${monthName()} $year"

    fun dayPadded(): String = day.toString().padStart(2, '0')

    fun yearMonthKey(): YearMonthKey = YearMonthKey(year, month)

    companion object {
        private val MONTH_NAMES = listOf(
            "January", "February", "March", "April", "May", "June",
            "July", "August", "September", "October", "November", "December",
        )

        fun today(): JournalDate {
            val cal = Calendar.getInstance()
            return JournalDate(
                year = cal.get(Calendar.YEAR),
                month = cal.get(Calendar.MONTH) + 1,
                day = cal.get(Calendar.DAY_OF_MONTH),
            )
        }

        fun daysInMonth(year: Int, month: Int): Int {
            val cal = Calendar.getInstance().apply {
                set(Calendar.YEAR, year)
                set(Calendar.MONTH, month - 1)
                set(Calendar.DAY_OF_MONTH, 1)
            }
            return cal.getActualMaximum(Calendar.DAY_OF_MONTH)
        }

        /** 0 = Sunday .. 6 = Saturday */
        fun firstWeekdayOffsetSunday(year: Int, month: Int): Int {
            val cal = Calendar.getInstance().apply {
                set(Calendar.YEAR, year)
                set(Calendar.MONTH, month - 1)
                set(Calendar.DAY_OF_MONTH, 1)
            }
            return cal.get(Calendar.DAY_OF_WEEK) - Calendar.SUNDAY
        }
    }
}

internal data class YearMonthKey(val year: Int, val month: Int) : Comparable<YearMonthKey> {
    override fun compareTo(other: YearMonthKey): Int {
        if (year != other.year) return year.compareTo(other.year)
        return month.compareTo(other.month)
    }

    fun label(): String = JournalDate(year, month, 1).monthYearLabel()
}

internal enum class JournalTab(val label: String) {
    LIST("List"),
    CALENDAR("Calendar"),
    MEDIA("Media"),
    MAP("Map"),
    TRASH("Trash"),
}

internal enum class MediaType(val label: String) {
    PHOTO("Photo"),
    VIDEO("Video"),
    AUDIO("Audio"),
    PDF("PDF"),
}

internal enum class MediaFilter(val label: String, val type: MediaType?) {
    ALL("All", null),
    PHOTO("Photo", MediaType.PHOTO),
    VIDEO("Video", MediaType.VIDEO),
    AUDIO("Audio", MediaType.AUDIO),
    PDF("PDF", MediaType.PDF),
}

internal enum class ArtworkStyle {
    SPA_SUNSET,
    BOOK_INDIGO,
    BOOK_AMBER,
    BOOK_AQUA,
    BOOK_ROSE,
    BOOK_EMERALD,
    MOUNTAIN_MIST,
    FOREST_TRAIL,
    VOICE_WAVE,
    DOC_SLATE,
}

internal data class JournalBook(
    val id: String,
    val name: String,
    val subtitle: String,
)

internal data class MediaAttachment(
    val id: String,
    val type: MediaType,
    val caption: String,
    val artwork: ArtworkStyle,
    val durationOrSize: String? = null,
)

internal data class EntryLocation(
    val placeName: String,
    val region: String,
    val latitude: Double,
    val longitude: Double,
)

internal data class CitySearchUiState(
    val results: List<EntryLocation> = emptyList(),
    val busy: Boolean = false,
    val message: String = "Search for a city, then select a result.",
)

internal data class JournalEntry(
    val id: String,
    val journalId: String,
    val title: String,
    val body: String,
    val date: JournalDate,
    val timeLabel: String,
    val tags: List<String> = emptyList(),
    val media: List<MediaAttachment> = emptyList(),
    val location: EntryLocation? = null,
    val trashedAtMs: Long? = null,
) {
    val primaryMedia: MediaAttachment? get() = media.firstOrNull()
}

internal data class MediaGridItem(
    val entry: JournalEntry,
    val attachment: MediaAttachment,
    val preview: ImageBitmap? = null,
)

internal data class MapCluster(
    val id: String,
    val placeName: String,
    val region: String,
    val latitude: Double,
    val longitude: Double,
    val entries: List<JournalEntry>,
) {
    val count: Int get() = entries.size
}
