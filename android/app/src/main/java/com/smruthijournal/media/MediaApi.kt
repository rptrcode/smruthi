package com.smruthijournal.media

import com.smruthijournal.core.network.ApiClient
import org.json.JSONArray
import org.json.JSONObject

/** Typed API client for Smruthi's FastAPI media attachments and voice-notes endpoints. */
internal class MediaApi(private val client: ApiClient) {

    suspend fun uploadAttachment(
        entityType: String,
        entityId: String,
        filename: String,
        contentType: String,
        bytes: ByteArray,
        caption: String = "",
        clientRef: String? = null,
    ): UploadedAttachment {
        val fields = buildMap {
            put("entity_type", entityType)
            put("entity_id", entityId)
            put("caption", caption)
            if (clientRef != null) put("client_ref", clientRef)
        }
        val obj = client.postMultipart(
            path = "/api/media/upload",
            fields = fields,
            fileField = "file",
            filename = filename,
            contentType = contentType,
            fileBytes = bytes,
        )
        return parseAttachment(obj)
    }

    suspend fun listAttachments(entityType: String, entityId: String? = null): List<UploadedAttachment> {
        val entityFilter = entityId?.let { "&entity_id=$it" }.orEmpty()
        val arr = client.getJsonArray("/api/media?entity_type=$entityType$entityFilter")
        return List(arr.length()) { parseAttachment(arr.getJSONObject(it)) }
    }

    suspend fun fetchFileBytes(fileUrl: String): ByteArray = client.getBytes(fileUrl)

    suspend fun deleteAttachment(attachmentId: String) {
        client.delete("/api/media/$attachmentId")
    }

    suspend fun uploadVoiceNote(
        filename: String,
        contentType: String,
        bytes: ByteArray,
        durationSeconds: Double? = null,
        clientRef: String? = null,
    ): VoiceNoteItem {
        val fields = buildMap {
            if (durationSeconds != null) put("duration_seconds", durationSeconds.toString())
            if (clientRef != null) put("client_ref", clientRef)
        }
        val obj = client.postMultipart(
            path = "/api/voice-notes",
            fields = fields,
            fileField = "file",
            filename = filename,
            contentType = contentType,
            fileBytes = bytes,
        )
        return parseVoiceNote(obj)
    }

    suspend fun listVoiceNotes(): List<VoiceNoteItem> {
        val arr = client.getJsonArray("/api/voice-notes")
        return List(arr.length()) { parseVoiceNote(arr.getJSONObject(it)) }
    }

    suspend fun updateTranscript(voiceNoteId: String, editedTranscript: String): VoiceNoteItem {
        val payload = JSONObject().apply { put("edited_transcript", editedTranscript) }
        return parseVoiceNote(client.putJson("/api/voice-notes/$voiceNoteId", payload))
    }

    suspend fun retryTranscription(voiceNoteId: String): VoiceNoteItem {
        return parseVoiceNote(client.postJson("/api/voice-notes/$voiceNoteId/retry", JSONObject()))
    }

    suspend fun promoteToJournal(voiceNoteId: String, title: String = ""): Pair<VoiceNoteItem, String> {
        val payload = JSONObject().apply {
            put("journal_id", "daily")
            if (title.isNotBlank()) put("title", title)
            put("tags", JSONArray(listOf("voice")))
        }
        val resp = client.postJson("/api/voice-notes/$voiceNoteId/to-journal", payload)
        return parseVoiceNote(resp.getJSONObject("voice_note")) to resp.getString("created_id")
    }

    suspend fun promoteToTask(voiceNoteId: String, title: String = ""): Pair<VoiceNoteItem, String> {
        val payload = JSONObject().apply {
            if (title.isNotBlank()) put("title", title)
            put("priority", 4)
        }
        val resp = client.postJson("/api/voice-notes/$voiceNoteId/to-task", payload)
        return parseVoiceNote(resp.getJSONObject("voice_note")) to resp.getString("created_id")
    }

    private fun parseAttachment(obj: JSONObject): UploadedAttachment = UploadedAttachment(
        id = obj.getString("id"),
        entityType = obj.getString("entity_type"),
        entityId = obj.getString("entity_id"),
        mediaType = obj.getString("media_type"),
        originalFilename = obj.optString("original_filename", "photo.jpg"),
        contentType = obj.optString("content_type", "image/jpeg"),
        sizeBytes = obj.optInt("size_bytes", 0),
        caption = obj.optString("caption", ""),
        fileUrl = obj.getString("file_url"),
        createdAt = obj.optString("created_at", ""),
    )

    private fun parseVoiceNote(obj: JSONObject): VoiceNoteItem = VoiceNoteItem(
        id = obj.getString("id"),
        originalFilename = obj.optString("original_filename", "voice.m4a"),
        sizeBytes = obj.optInt("size_bytes", 0),
        durationSeconds = if (obj.isNull("duration_seconds")) null else obj.optDouble("duration_seconds"),
        status = obj.optString("status", "pending"),
        transcript = obj.optString("transcript", ""),
        editedTranscript = if (obj.isNull("edited_transcript")) null else obj.optString("edited_transcript"),
        effectiveTranscript = obj.optString("effective_transcript", ""),
        errorMessage = if (obj.isNull("error_message")) null else obj.optString("error_message"),
        linkedEntryId = if (obj.isNull("linked_entry_id")) null else obj.optString("linked_entry_id"),
        linkedTaskId = if (obj.isNull("linked_task_id")) null else obj.optString("linked_task_id"),
        audioUrl = obj.optString("audio_url", ""),
        createdAt = obj.optString("created_at", ""),
    )
}
