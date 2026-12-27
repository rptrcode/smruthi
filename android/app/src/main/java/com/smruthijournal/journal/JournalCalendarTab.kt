package com.smruthijournal.journal

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.smruthijournal.media.UploadedAttachment
import com.smruthijournal.ui.components.SmruthiCard
import com.smruthijournal.ui.components.SmruthiMediaArtwork
import com.smruthijournal.ui.theme.LocalSmruthiColors

private val WEEKDAYS = listOf("SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT")

@Composable
internal fun JournalCalendarTab(
    entriesByDate: Map<JournalDate, List<JournalEntry>>,
    months: List<YearMonthKey>,
    today: JournalDate,
    selectedDate: JournalDate?,
    photosByDate: Map<JournalDate, UploadedAttachment>,
    previews: Map<String, ImageBitmap>,
    onLoadPhoto: (UploadedAttachment) -> Unit,
    onSelectDate: (JournalDate?) -> Unit,
    onEntryClick: (JournalEntry) -> Unit,
    modifier: Modifier = Modifier,
) {
    Column(modifier = modifier.fillMaxSize()) {
        // Sticky weekday header
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(MaterialTheme.colorScheme.surface)
                .padding(horizontal = 6.dp, vertical = 8.dp),
        ) {
            WEEKDAYS.forEach { day ->
                Text(
                    text = day,
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.weight(1f),
                )
            }
        }
        HorizontalDivider(color = LocalSmruthiColors.current.subtleBorder)

        Box(modifier = Modifier.weight(1f)) {
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(bottom = if (selectedDate != null) 200.dp else 112.dp),
            ) {
                months.forEach { ym ->
                    item(key = "cal-${ym.year}-${ym.month}") {
                        MonthCalendarBlock(
                            yearMonth = ym,
                            entriesByDate = entriesByDate,
                            selectedDate = selectedDate,
                            today = today,
                            photosByDate = photosByDate,
                            previews = previews,
                            onLoadPhoto = onLoadPhoto,
                            onDateTap = onSelectDate,
                        )
                    }
                }
            }

            // Selected multi-entry day quick drawer
            val activeDayEntries = selectedDate?.let { entriesByDate[it].orEmpty() }.orEmpty()
            if (selectedDate != null && activeDayEntries.isNotEmpty()) {
                Surface(
                    modifier = Modifier
                        .align(Alignment.BottomCenter)
                        .fillMaxWidth()
                        .padding(horizontal = 14.dp, vertical = 12.dp),
                    shape = RoundedCornerShape(18.dp),
                    color = LocalSmruthiColors.current.cardSurface,
                    shadowElevation = 6.dp,
                    border = BorderStroke(1.dp, LocalSmruthiColors.current.subtleBorder),
                ) {
                    Column(
                        modifier = Modifier.padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                text = "${selectedDate.monthName()} ${selectedDate.day}, ${selectedDate.year}",
                                style = MaterialTheme.typography.titleSmall,
                                color = MaterialTheme.colorScheme.primary,
                            )
                            Text(
                                text = "Close",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.clickable { onSelectDate(null) },
                            )
                        }
                        activeDayEntries.forEach { entry ->
                            SmruthiCard(
                                onClick = { onEntryClick(entry) },
                                contentPadding = PaddingValues(12.dp),
                            ) {
                                Text(
                                    text = entry.title,
                                    style = MaterialTheme.typography.titleSmall,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                Text(
                                    text = entry.body,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun MonthCalendarBlock(
    yearMonth: YearMonthKey,
    entriesByDate: Map<JournalDate, List<JournalEntry>>,
    selectedDate: JournalDate?,
    today: JournalDate,
    photosByDate: Map<JournalDate, UploadedAttachment>,
    previews: Map<String, ImageBitmap>,
    onLoadPhoto: (UploadedAttachment) -> Unit,
    onDateTap: (JournalDate) -> Unit,
) {
    val firstOffset = JournalDate.firstWeekdayOffsetSunday(yearMonth.year, yearMonth.month)
    val daysCount = JournalDate.daysInMonth(yearMonth.year, yearMonth.month)
    val totalCells = ((firstOffset + daysCount + 6) / 7) * 7
    val rows = totalCells / 7
    val colors = LocalSmruthiColors.current

    Column(modifier = Modifier.fillMaxWidth().padding(bottom = 10.dp)) {
        Text(
            text = yearMonth.label(),
            style = MaterialTheme.typography.titleSmall,
            fontWeight = FontWeight.Bold,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
        )

        for (r in 0 until rows) {
            Row(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 4.dp, vertical = 1.dp),
                horizontalArrangement = Arrangement.spacedBy(2.dp),
            ) {
                for (c in 0 until 7) {
                    val cellIdx = r * 7 + c
                    val dayNum = cellIdx - firstOffset + 1
                    if (dayNum in 1..daysCount) {
                        val date = JournalDate(yearMonth.year, yearMonth.month, dayNum)
                        val dayEntries = entriesByDate[date].orEmpty()
                        val photo = photosByDate[date]
                        val thumbnail = photo?.let { previews[it.id] }
                        if (photo != null && thumbnail == null) {
                            LaunchedEffect(photo.id) { onLoadPhoto(photo) }
                        }
                        val photoMedia = dayEntries.firstNotNullOfOrNull { e ->
                            e.media.firstOrNull { it.type == MediaType.PHOTO }
                        }
                        val isToday = date == today
                        val isSelected = date == selectedDate
                        val hasEntries = dayEntries.isNotEmpty()

                        val cellShape = RoundedCornerShape(6.dp)
                        val showsArtwork = thumbnail != null || (photoMedia != null && !isToday)
                        val highlight = if (thumbnail != null && (isToday || isSelected)) {
                            Modifier.border(
                                2.dp,
                                if (isToday) colors.todayTile else MaterialTheme.colorScheme.secondary,
                                cellShape,
                            )
                        } else {
                            Modifier
                        }
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .aspectRatio(1f)
                                .clip(cellShape)
                                .background(
                                    when {
                                        isToday -> colors.todayTile
                                        isSelected -> MaterialTheme.colorScheme.secondary
                                        hasEntries && photoMedia == null -> MaterialTheme.colorScheme.primary
                                        else -> MaterialTheme.colorScheme.surface
                                    },
                                )
                                .then(highlight)
                                .clickable { onDateTap(date) },
                            contentAlignment = Alignment.Center,
                        ) {
                            if (thumbnail != null) {
                                Image(
                                    bitmap = thumbnail,
                                    contentDescription = "Journal photo",
                                    contentScale = ContentScale.Crop,
                                    modifier = Modifier.fillMaxSize(),
                                )
                            } else if (photoMedia != null && !isToday) {
                                SmruthiMediaArtwork(
                                    style = photoMedia.artwork,
                                    mediaType = photoMedia.type,
                                    label = "",
                                    compact = true,
                                    modifier = Modifier.fillMaxSize(),
                                )
                            }
                            if (showsArtwork) {
                                Box(
                                    modifier = Modifier
                                        .fillMaxSize()
                                        .background(Color.Black.copy(alpha = 0.25f)),
                                )
                            }
                            Text(
                                text = dayNum.toString(),
                                fontSize = 15.sp,
                                fontWeight = if (hasEntries || isToday) FontWeight.Bold else FontWeight.Medium,
                                color = when {
                                    showsArtwork -> Color.White
                                    isToday -> colors.todayTileContent
                                    hasEntries || isSelected -> Color.White
                                    else -> MaterialTheme.colorScheme.onSurface
                                },
                            )
                        }
                    } else {
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .aspectRatio(1f)
                                .background(MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.35f)),
                        )
                    }
                }
            }
            Spacer(Modifier.height(1.dp))
        }
    }
}
