package com.smruthijournal.journal

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.smruthijournal.ui.components.SmruthiCard
import com.smruthijournal.ui.components.SmruthiMediaArtwork

@Composable
internal fun JournalMediaTab(
    selectedFilter: MediaFilter,
    onSelectFilter: (MediaFilter) -> Unit,
    mediaItems: List<MediaGridItem>,
    onItemClick: (JournalEntry) -> Unit,
    modifier: Modifier = Modifier,
) {
    Column(modifier = modifier.fillMaxSize()) {
        // Segmented filter control: All | Photo | Video | Audio | PDF
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 12.dp, vertical = 10.dp),
            shape = RoundedCornerShape(12.dp),
            color = MaterialTheme.colorScheme.surfaceVariant,
        ) {
            Row(
                modifier = Modifier.fillMaxWidth().padding(3.dp),
                horizontalArrangement = Arrangement.spacedBy(2.dp),
            ) {
                MediaFilter.entries.forEach { filter ->
                    val selected = filter == selectedFilter
                    Surface(
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(9.dp))
                            .clickable { onSelectFilter(filter) },
                        shape = RoundedCornerShape(9.dp),
                        color = if (selected) MaterialTheme.colorScheme.surface else Color.Transparent,
                        shadowElevation = if (selected) 2.dp else 0.dp,
                    ) {
                        Text(
                            text = filter.label,
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                            color = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                            textAlign = TextAlign.Center,
                            modifier = Modifier.padding(vertical = 8.dp),
                        )
                    }
                }
            }
        }

        if (mediaItems.isEmpty()) {
            Box(
                modifier = Modifier.fillMaxSize().padding(24.dp),
                contentAlignment = Alignment.Center,
            ) {
                SmruthiCard {
                    Text(
                        text = "No ${selectedFilter.label.lowercase()} attachments yet",
                        style = MaterialTheme.typography.titleMedium,
                    )
                    Text(
                        text = "Switch filters or tap + to add an entry with media.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        } else {
            LazyVerticalGrid(
                columns = GridCells.Fixed(3),
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(start = 2.dp, end = 2.dp, bottom = 112.dp),
                horizontalArrangement = Arrangement.spacedBy(3.dp),
                verticalArrangement = Arrangement.spacedBy(3.dp),
            ) {
                items(mediaItems, key = { it.attachment.id }) { item ->
                    MediaTile(
                        item = item,
                        onClick = { onItemClick(item.entry) },
                    )
                }
            }
        }
    }
}

@Composable
private fun MediaTile(
    item: MediaGridItem,
    onClick: () -> Unit,
) {
    Box(
        modifier = Modifier
            .aspectRatio(1f)
            .clip(RoundedCornerShape(4.dp))
            .clickable(onClick = onClick),
    ) {
        if (item.preview != null) {
            Image(
                bitmap = item.preview,
                contentDescription = item.attachment.caption,
                contentScale = androidx.compose.ui.layout.ContentScale.Crop,
                modifier = Modifier.fillMaxSize(),
            )
        } else {
            SmruthiMediaArtwork(
                style = item.attachment.artwork,
                mediaType = item.attachment.type,
                label = item.attachment.caption,
                modifier = Modifier.fillMaxSize(),
            )
        }

        // Bottom gradient scrim for crisp date overlay (matching reference screenshot)
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(
                    Brush.verticalGradient(
                        0.45f to Color.Transparent,
                        1.0f to Color.Black.copy(alpha = 0.62f),
                    ),
                ),
        )

        Column(
            modifier = Modifier
                .align(Alignment.BottomEnd)
                .padding(horizontal = 7.dp, vertical = 5.dp),
            horizontalAlignment = Alignment.End,
        ) {
            Text(
                text = item.entry.date.dayPadded(),
                color = Color.White.copy(alpha = 0.92f),
                fontSize = 22.sp,
                lineHeight = 22.sp,
                fontWeight = FontWeight.Bold,
            )
            Text(
                text = item.entry.date.monthYearLabel(),
                color = Color.White.copy(alpha = 0.88f),
                fontSize = 10.sp,
                lineHeight = 12.sp,
                fontWeight = FontWeight.Medium,
            )
        }
    }
}
