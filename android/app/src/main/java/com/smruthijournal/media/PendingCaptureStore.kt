package com.smruthijournal.media

import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * Local offline staging queue in `filesDir/pending_uploads/`.
 * Preserves captured photos & voice recordings when the desktop server is unreachable,
 * using `clientRef` UUIDs so retries never duplicate records on the server.
 */
internal class PendingCaptureStore(private val rootDir: File) {
    private val manifestFile = File(rootDir, "queue.json")

    fun list(): List<PendingCapture> {
        if (!manifestFile.exists()) return emptyList()
        return runCatching {
            val arr = JSONArray(manifestFile.readText(Charsets.UTF_8))
            List(arr.length()) { idx ->
                val obj = arr.getJSONObject(idx)
                PendingCapture(
                    clientRef = obj.getString("client_ref"),
                    kind = obj.getString("kind"),
                    localFilename = obj.getString("local_filename"),
                    originalFilename = obj.optString("original_filename", "upload.bin"),
                    contentType = obj.optString("content_type", "application/octet-stream"),
                    entityType = if (obj.isNull("entity_type")) null else obj.optString("entity_type"),
                    entityId = if (obj.isNull("entity_id")) null else obj.optString("entity_id"),
                    caption = obj.optString("caption", ""),
                    durationSeconds = if (obj.isNull("duration_seconds")) null else obj.optDouble("duration_seconds"),
                )
            }
        }.getOrDefault(emptyList())
    }

    fun enqueue(item: PendingCapture, bytes: ByteArray) {
        rootDir.mkdirs()
        File(rootDir, item.localFilename).writeBytes(bytes)
        val updated = list().filterNot { it.clientRef == item.clientRef } + item
        writeManifest(updated)
    }

    fun readBytes(item: PendingCapture): ByteArray? {
        val file = File(rootDir, item.localFilename)
        return if (file.exists()) file.readBytes() else null
    }

    fun remove(clientRef: String) {
        val current = list()
        val target = current.firstOrNull { it.clientRef == clientRef }
        target?.let { File(rootDir, it.localFilename).delete() }
        writeManifest(current.filterNot { it.clientRef == clientRef })
    }

    private fun writeManifest(items: List<PendingCapture>) {
        rootDir.mkdirs()
        val arr = JSONArray()
        items.forEach { item ->
            arr.put(
                JSONObject().apply {
                    put("client_ref", item.clientRef)
                    put("kind", item.kind)
                    put("local_filename", item.localFilename)
                    put("original_filename", item.originalFilename)
                    put("content_type", item.contentType)
                    if (item.entityType != null) put("entity_type", item.entityType)
                    if (item.entityId != null) put("entity_id", item.entityId)
                    put("caption", item.caption)
                    if (item.durationSeconds != null) put("duration_seconds", item.durationSeconds)
                },
            )
        }
        manifestFile.writeText(arr.toString(), Charsets.UTF_8)
    }
}
