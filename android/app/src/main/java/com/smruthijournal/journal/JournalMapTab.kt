package com.smruthijournal.journal

import android.graphics.BitmapFactory
import android.util.Log
import androidx.compose.foundation.Image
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
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.smruthijournal.media.UploadedAttachment
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import java.net.HttpURLConnection
import java.net.URL
import kotlin.math.PI
import kotlin.math.atan
import kotlin.math.floor
import kotlin.math.ln
import kotlin.math.log2
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sinh
import kotlin.math.sin

private const val TILE_SIZE = 256
private const val MAX_LATITUDE = 85.05112878
private const val USER_AGENT = "SmruthiJournal/0.1 (+https://smruthi.siritech.cc)"

@Composable
internal fun JournalMapTab(
    clusters: List<MapCluster>,
    totalMappedEntries: Int,
    selectedCluster: MapCluster?,
    previews: Map<String, ImageBitmap>,
    attachmentsByEntry: Map<String, List<UploadedAttachment>>,
    onLoadAttachments: () -> Unit,
    onLoadPreview: (UploadedAttachment) -> Unit,
    onSelectCluster: (String?) -> Unit,
    onEntryClick: (JournalEntry) -> Unit,
    modifier: Modifier = Modifier,
) {
    val tiles = remember { mutableStateMapOf<String, ImageBitmap>() }
    var viewport by remember { mutableStateOf(MapViewport(12.9716, 77.5946, 5.0)) }
    var canvasSize by remember { mutableStateOf(IntSize.Zero) }
    var status by remember { mutableStateOf("Loading OpenStreetMap tiles…") }
    var tileReloadVersion by remember { mutableStateOf(0) }
    val currentViewport by rememberUpdatedState(viewport)
    val currentCanvasSize by rememberUpdatedState(canvasSize)
    val density = LocalDensity.current.density
    val tileSizePx = (TILE_SIZE * density).toDouble()

    LaunchedEffect(Unit) { onLoadAttachments() }
    LaunchedEffect(clusters, canvasSize) {
        if (canvasSize.width <= 0 || canvasSize.height <= 0 || clusters.isEmpty()) return@LaunchedEffect
        viewport = MapViewport(
            clusters.map { it.latitude }.average().coerceIn(-MAX_LATITUDE, MAX_LATITUDE),
            clusters.map { it.longitude }.average(),
            fitZoom(clusters, canvasSize.width, canvasSize.height, tileSizePx),
        )
    }
    LaunchedEffect(viewport, canvasSize, tileSizePx, tileReloadVersion) {
        if (canvasSize.width <= 0 || canvasSize.height <= 0) return@LaunchedEffect
        // Gestures can update the viewport many times per second. Debounce network work so
        // a short pan or pinch does not repeatedly cancel and restart the visible tile batch.
        delay(160)
        val center = project(viewport.latitude, viewport.longitude, viewport.zoom, tileSizePx)
        val left = center.first - canvasSize.width / 2.0
        val top = center.second - canvasSize.height / 2.0
        val tileZoom = viewport.zoom.roundToInt().coerceIn(2, 19)
        val tileScale = 2.0.pow(viewport.zoom - tileZoom)
        val tileSpan = tileSizePx * tileScale
        val maxTiles = 1 shl tileZoom
        val xRange = floor(left / tileSpan).toInt()..floor((left + canvasSize.width) / tileSpan).toInt()
        val yRange = floor(top / tileSpan).toInt()..floor((top + canvasSize.height) / tileSpan).toInt()
        var failed = false
        val visible = buildList {
            for (y in yRange) for (x in xRange) if (y in 0 until maxTiles) {
                add(Tile(tileZoom, Math.floorMod(x, maxTiles), y))
            }
        }.distinct()
        val missing = visible.filterNot { tiles.containsKey(it.key) }
        if (missing.isNotEmpty() && tiles.isEmpty()) status = "Loading OpenStreetMap tiles…"
        missing.forEach { tile ->
            try {
                val bitmap = withContext(Dispatchers.IO) {
                    val connection = URL("https://tile.openstreetmap.org/${tile.zoom}/${tile.x}/${tile.y}.png")
                        .openConnection() as HttpURLConnection
                    try {
                        connection.connectTimeout = 8_000
                        connection.readTimeout = 10_000
                        connection.setRequestProperty("User-Agent", USER_AGENT)
                        connection.inputStream.use { BitmapFactory.decodeStream(it)?.asImageBitmap() }
                    } finally {
                        connection.disconnect()
                    }
                }
                if (bitmap == null) failed = true else tiles[tile.key] = bitmap
            } catch (error: Exception) {
                if (error is CancellationException) throw error
                failed = true
                Log.w("SmruthiMap", "Could not load visible OSM tile ${tile.key}", error)
            }
        }
        status = if (failed) "Some tiles failed. Tap Retry when connected." else "© OpenStreetMap contributors"
    }

    Column(modifier.fillMaxSize()) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 4.dp),
            horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Text("$totalMappedEntries located entries", style = MaterialTheme.typography.labelLarge)
            Button(onClick = {
                if (clusters.isNotEmpty() && canvasSize.width > 0) {
                    viewport = MapViewport(clusters.map { it.latitude }.average(), clusters.map { it.longitude }.average(),
                    fitZoom(clusters, canvasSize.width, canvasSize.height, tileSizePx))
                }
            }) { Text("Fit all") }
        }
        BoxWithConstraints(
            Modifier.weight(1f).fillMaxWidth().clipToBounds().background(MaterialTheme.colorScheme.surfaceVariant)
                .pointerInput(Unit) {
                    detectTransformGestures { centroid, pan, zoom, _ ->
                        val current = currentViewport
                        val size = currentCanvasSize
                        val oldCenter = project(current.latitude, current.longitude, current.zoom, tileSizePx)
                        val nextZoom = (current.zoom + log2(zoom.toDouble())).coerceIn(2.0, 19.0)
                        val factor = 2.0.pow(nextZoom - current.zoom)
                        val focalX = oldCenter.first + size.width / 2.0 - centroid.x
                        val focalY = oldCenter.second + size.height / 2.0 - centroid.y
                        val nextCenterX = focalX * factor + centroid.x - pan.x - size.width / 2.0
                        val nextCenterY = focalY * factor + centroid.y - pan.y - size.height / 2.0
                        val coordinate = unproject(nextCenterX, nextCenterY, nextZoom, tileSizePx)
                        viewport = current.copy(latitude = coordinate.first, longitude = coordinate.second, zoom = nextZoom)
                    }
                }
                .onSizeChanged { canvasSize = it },
        ) {
            val center = project(viewport.latitude, viewport.longitude, viewport.zoom, tileSizePx)
            val left = center.first - canvasSize.width / 2.0
            val top = center.second - canvasSize.height / 2.0
            val currentWorldSize = tileSizePx * 2.0.pow(viewport.zoom)
            // Scaled cached tiles keep the raster visible until sharper tiles arrive.
            tiles.entries.sortedBy { it.key.substringBefore('/').toIntOrNull() ?: 0 }.forEach { (key, image) ->
                val parts = key.split('/')
                if (parts.size != 3) return@forEach
                val sourceZoom = parts[0].toIntOrNull() ?: return@forEach
                val tileX = parts[1].toIntOrNull() ?: return@forEach
                val tileY = parts[2].toIntOrNull() ?: return@forEach
                val tileSpan = tileSizePx * 2.0.pow(viewport.zoom - sourceZoom)
                val worldX = tileX * tileSpan
                val worldY = tileY * tileSpan
                val firstWorldCopy = floor((left - worldX) / currentWorldSize).toInt()
                val lastWorldCopy = floor((left + canvasSize.width - worldX) / currentWorldSize).toInt()
                for (copy in firstWorldCopy..lastWorldCopy) {
                    val screenX = worldX + copy * currentWorldSize - left
                    val screenY = worldY - top
                    if (screenX + tileSpan <= 0 || screenX >= canvasSize.width ||
                        screenY + tileSpan <= 0 || screenY >= canvasSize.height) continue
                    Image(image, null,
                        Modifier.offset { IntOffset(screenX.roundToInt(), screenY.roundToInt()) }
                            .size(width = (tileSpan / density).dp, height = (tileSpan / density).dp),
                        contentScale = ContentScale.FillBounds)
                }
            }
            clusters.forEach { cluster ->
                val point = project(cluster.latitude, cluster.longitude, viewport.zoom, tileSizePx)
                val markerX = point.first - left
                val markerY = point.second - top
                val photo = cluster.entries.asSequence().flatMap { attachmentsByEntry[it.id].orEmpty().asSequence() }
                    .firstOrNull { it.mediaType == "PHOTO" }
                if (photo != null) onLoadPreview(photo)
                Box(Modifier.offset { IntOffset((markerX - 23).roundToInt(), (markerY - 23).roundToInt()) }
                    .size(46.dp).clip(CircleShape).background(MaterialTheme.colorScheme.primary)
                    .clickable { onSelectCluster(if (selectedCluster?.id == cluster.id) null else cluster.id) },
                    contentAlignment = Alignment.Center) {
                    val bitmap = photo?.let { previews[it.id] }
                    if (bitmap != null) Image(bitmap, photo.caption.ifBlank { photo.originalFilename },
                        Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                    Text(cluster.count.toString(), color = Color.White, fontSize = 11.sp,
                        modifier = Modifier.align(Alignment.BottomEnd).background(MaterialTheme.colorScheme.primary, CircleShape).padding(3.dp))
                }
            }
            Surface(Modifier.align(Alignment.BottomStart).padding(8.dp), shape = RoundedCornerShape(8.dp)) {
                Text(status, Modifier.padding(horizontal = 8.dp, vertical = 4.dp), style = MaterialTheme.typography.labelSmall)
            }
            if (status.startsWith("Some tiles failed")) {
                Button(onClick = {
                    status = "Loading OpenStreetMap tiles…"
                    tileReloadVersion += 1
                },
                    modifier = Modifier.align(Alignment.BottomEnd).padding(8.dp)) { Text("Retry") }
            }
        }
        selectedCluster?.let { cluster ->
            Column(Modifier.fillMaxWidth().height(145.dp).padding(horizontal = 10.dp)) {
                Text(cluster.placeName, style = MaterialTheme.typography.titleSmall)
                LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp), contentPadding = PaddingValues(bottom = 6.dp)) {
                    items(cluster.entries, key = { it.id }) { entry ->
                        val photos = attachmentsByEntry[entry.id].orEmpty().filter { it.mediaType == "PHOTO" }
                        photos.forEach(onLoadPreview)
                        Surface(Modifier.size(width = 160.dp, height = 112.dp).clickable { onEntryClick(entry) }, shape = RoundedCornerShape(10.dp)) {
                            Column {
                                photos.firstOrNull()?.let { photo -> previews[photo.id]?.let { Image(it, photo.caption, Modifier.fillMaxWidth().weight(1f), contentScale = ContentScale.Crop) } }
                                Text(entry.title, Modifier.padding(6.dp), maxLines = 1, overflow = TextOverflow.Ellipsis)
                            }
                        }
                    }
                }
            }
        }
    }
}

private data class MapViewport(val latitude: Double, val longitude: Double, val zoom: Double)
private data class Tile(val zoom: Int, val x: Int, val y: Int) { val key get() = "$zoom/$x/$y" }

private fun project(latitude: Double, longitude: Double, zoom: Double, tileSize: Double = TILE_SIZE.toDouble()): Pair<Double, Double> {
    val lat = latitude.coerceIn(-MAX_LATITUDE, MAX_LATITUDE)
    val world = tileSize * 2.0.pow(zoom)
    val sinLat = sin(lat * PI / 180.0)
    return (longitude + 180.0) / 360.0 * world to (0.5 - ln((1 + sinLat) / (1 - sinLat)) / (4 * PI)) * world
}

private fun unproject(x: Double, y: Double, zoom: Double, tileSize: Double = TILE_SIZE.toDouble()): Pair<Double, Double> {
    val world = tileSize * 2.0.pow(zoom)
    val longitude = x / world * 360.0 - 180.0
    val n = PI - 2.0 * PI * y / world
    return (atan(sinh(n)) * 180.0 / PI).coerceIn(-MAX_LATITUDE, MAX_LATITUDE) to longitude
}

private fun fitZoom(clusters: List<MapCluster>, width: Int, height: Int, tileSize: Double = TILE_SIZE.toDouble()): Double {
    if (clusters.size < 2) return 13.0
    val points = clusters.map { project(it.latitude, it.longitude, 19.0, tileSize) }
    val dx = (points.maxOf { it.first } - points.minOf { it.first }).coerceAtLeast(1.0)
    val dy = (points.maxOf { it.second } - points.minOf { it.second }).coerceAtLeast(1.0)
    return (19 + log2(minOf(width * .75 / dx, height * .75 / dy))).coerceIn(3.0, 15.0)
}
