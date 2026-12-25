package com.smruthijournal.journal

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.smruthijournal.R
import com.smruthijournal.ui.components.SmruthiCard
import com.smruthijournal.ui.theme.LocalSmruthiColors
import kotlin.math.roundToInt

// Bounding box covering Karnataka sample pins (11.8..15.9 N, 73.8..78.2 E)
private const val MIN_LAT = 11.8
private const val MAX_LAT = 15.9
private const val MIN_LNG = 73.8
private const val MAX_LNG = 78.2

@Composable
internal fun JournalMapTab(
    clusters: List<MapCluster>,
    totalMappedEntries: Int,
    selectedCluster: MapCluster?,
    onSelectCluster: (String?) -> Unit,
    onEntryClick: (JournalEntry) -> Unit,
    modifier: Modifier = Modifier,
) {
    var scale by remember { mutableFloatStateOf(1f) }
    var panX by remember { mutableFloatStateOf(0f) }
    var panY by remember { mutableFloatStateOf(0f) }
    var showMapInfo by remember { mutableStateOf(false) }
    val colors = LocalSmruthiColors.current

    Column(modifier = modifier.fillMaxSize()) {
        // Sub-toolbar matching reference screenshot (info, recenter, fit-all, entry count)
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.55f))
                .padding(horizontal = 8.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            IconButton(onClick = { showMapInfo = !showMapInfo }, modifier = Modifier.size(36.dp)) {
                Icon(
                    painter = painterResource(R.drawable.ic_info),
                    contentDescription = "Map info",
                    tint = MaterialTheme.colorScheme.onPrimaryContainer,
                    modifier = Modifier.size(20.dp),
                )
            }
            IconButton(
                onClick = {
                    scale = 1.25f
                    panX = 0f
                    panY = 0f
                },
                modifier = Modifier.size(36.dp),
            ) {
                Icon(
                    painter = painterResource(R.drawable.ic_navigation),
                    contentDescription = "Focus Bengaluru",
                    tint = MaterialTheme.colorScheme.onPrimaryContainer,
                    modifier = Modifier.size(19.dp),
                )
            }
            IconButton(
                onClick = {
                    scale = 1f
                    panX = 0f
                    panY = 0f
                    onSelectCluster(null)
                },
                modifier = Modifier.size(36.dp),
            ) {
                Icon(
                    painter = painterResource(R.drawable.ic_expand),
                    contentDescription = "Fit all pins",
                    tint = MaterialTheme.colorScheme.onPrimaryContainer,
                    modifier = Modifier.size(19.dp),
                )
            }
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                modifier = Modifier.padding(start = 6.dp),
            ) {
                Icon(
                    painter = painterResource(R.drawable.ic_layers),
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.onPrimaryContainer,
                    modifier = Modifier.size(18.dp),
                )
                Text(
                    text = totalMappedEntries.toString(),
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onPrimaryContainer,
                )
            }
        }

        // Interactive pan & zoom map canvas
        BoxWithConstraints(
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth()
                .background(colors.mapLand)
                .pointerInput(Unit) {
                    detectTransformGestures { _, pan, zoom, _ ->
                        scale = (scale * zoom).coerceIn(0.85f, 2.4f)
                        panX = (panX + pan.x).coerceIn(-360f, 360f)
                        panY = (panY + pan.y).coerceIn(-360f, 360f)
                    }
                },
        ) {
            val widthPx = with(LocalDensity.current) { maxWidth.toPx() }
            val heightPx = with(LocalDensity.current) { maxHeight.toPx() }

            // Stylized offline terrain, coast, parks & highways
            Canvas(modifier = Modifier.fillMaxSize()) {
                val cx = size.width / 2f
                val cy = size.height / 2f

                fun mapPt(nx: Float, ny: Float): Offset = Offset(
                    x = cx + ((nx - 0.5f) * size.width) * scale + panX,
                    y = cy + ((ny - 0.5f) * size.height) * scale + panY,
                )

                // Western sea/water edge
                val waterPath = Path().apply {
                    val p0 = mapPt(-0.15f, -0.1f)
                    val p1 = mapPt(0.18f, -0.1f)
                    val p2 = mapPt(0.14f, 0.38f)
                    val p3 = mapPt(0.24f, 0.85f)
                    val p4 = mapPt(0.16f, 1.15f)
                    val p5 = mapPt(-0.15f, 1.15f)
                    moveTo(p0.x, p0.y)
                    lineTo(p1.x, p1.y)
                    lineTo(p2.x, p2.y)
                    lineTo(p3.x, p3.y)
                    lineTo(p4.x, p4.y)
                    lineTo(p5.x, p5.y)
                    close()
                }
                drawPath(waterPath, color = colors.mapWater)

                // Western Ghats / green park regions
                drawCircle(
                    color = colors.mapPark,
                    radius = size.minDimension * 0.24f * scale,
                    center = mapPt(0.42f, 0.72f),
                )
                drawCircle(
                    color = colors.mapPark,
                    radius = size.minDimension * 0.19f * scale,
                    center = mapPt(0.45f, 0.54f),
                )
                drawCircle(
                    color = colors.mapPark,
                    radius = size.minDimension * 0.16f * scale,
                    center = mapPt(0.66f, 0.22f),
                )

                // Major highway curves
                val nh48 = Path().apply {
                    val a = mapPt(0.32f, 0.05f)
                    val b = mapPt(0.56f, 0.45f)
                    val c = mapPt(0.84f, 0.72f)
                    moveTo(a.x, a.y)
                    quadraticTo(b.x, b.y, c.x, c.y)
                }
                drawPath(
                    path = nh48,
                    color = colors.mapRoad,
                    style = Stroke(width = 7f * scale, cap = StrokeCap.Round),
                )

                val nh275 = Path().apply {
                    val a = mapPt(0.84f, 0.72f)
                    val b = mapPt(0.64f, 0.85f)
                    val c = mapPt(0.38f, 0.82f)
                    moveTo(a.x, a.y)
                    quadraticTo(b.x, b.y, c.x, c.y)
                }
                drawPath(
                    path = nh275,
                    color = colors.mapRoad,
                    style = Stroke(width = 6f * scale, cap = StrokeCap.Round),
                )
            }

            // Clustered entry pins
            clusters.forEach { cluster ->
                val nx = ((cluster.longitude - MIN_LNG) / (MAX_LNG - MIN_LNG)).toFloat().coerceIn(0.12f, 0.90f)
                val ny = (1.0 - (cluster.latitude - MIN_LAT) / (MAX_LAT - MIN_LAT)).toFloat().coerceIn(0.12f, 0.86f)
                val px = (widthPx / 2f) + ((nx - 0.5f) * widthPx) * scale + panX
                val py = (heightPx / 2f) + ((ny - 0.5f) * heightPx) * scale + panY
                val isSelected = selectedCluster?.id == cluster.id
                val pinSize = if (cluster.count >= 5) 46.dp else 38.dp
                val pinHalfPx = with(LocalDensity.current) { (pinSize / 2).toPx() }

                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    modifier = Modifier.offset {
                        IntOffset(
                            x = (px - pinHalfPx).roundToInt(),
                            y = (py - pinHalfPx).roundToInt(),
                        )
                    },
                ) {
                    Surface(
                        modifier = Modifier
                            .size(pinSize)
                            .clip(CircleShape)
                            .clickable { onSelectCluster(if (isSelected) null else cluster.id) },
                        shape = CircleShape,
                        color = if (isSelected) MaterialTheme.colorScheme.secondary else MaterialTheme.colorScheme.primary,
                        border = BorderStroke(2.5.dp, Color.White),
                        shadowElevation = if (isSelected) 8.dp else 4.dp,
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Text(
                                text = cluster.count.toString(),
                                color = Color.White,
                                fontSize = 14.sp,
                                fontWeight = FontWeight.Bold,
                            )
                        }
                    }
                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = MaterialTheme.colorScheme.surface.copy(alpha = 0.88f),
                        modifier = Modifier.padding(top = 3.dp),
                    ) {
                        Text(
                            text = cluster.placeName.substringBefore(","),
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurface,
                            fontWeight = FontWeight.SemiBold,
                            modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp),
                        )
                    }
                }
            }

            // Info banner when (i) is tapped
            if (showMapInfo) {
                Surface(
                    modifier = Modifier
                        .align(Alignment.TopCenter)
                        .padding(12.dp),
                    shape = RoundedCornerShape(14.dp),
                    color = MaterialTheme.colorScheme.surface,
                    shadowElevation = 4.dp,
                    border = BorderStroke(1.dp, colors.subtleBorder),
                ) {
                    Text(
                        text = "Pinch or drag to explore · Tap any indigo cluster to browse entries from that place.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                    )
                }
            }

            // Selected cluster entries sheet
            if (selectedCluster != null) {
                Surface(
                    modifier = Modifier
                        .align(Alignment.BottomCenter)
                        .fillMaxWidth()
                        .padding(start = 12.dp, end = 12.dp, bottom = 92.dp),
                    shape = RoundedCornerShape(18.dp),
                    color = colors.cardSurface,
                    shadowElevation = 8.dp,
                    border = BorderStroke(1.dp, colors.subtleBorder),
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
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = selectedCluster.placeName,
                                    style = MaterialTheme.typography.titleSmall,
                                    color = MaterialTheme.colorScheme.primary,
                                )
                                Text(
                                    text = "${selectedCluster.count} journal ${if (selectedCluster.count == 1) "entry" else "entries"} · ${selectedCluster.region}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                            Text(
                                text = "Close",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.clickable { onSelectCluster(null) },
                            )
                        }
                        selectedCluster.entries.take(3).forEach { entry ->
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
                                    text = "${entry.date.dayPadded()} ${entry.date.monthYearLabel()} · ${entry.timeLabel}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}
