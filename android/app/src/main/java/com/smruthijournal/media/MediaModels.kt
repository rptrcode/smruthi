package com.smruthijournal.media

internal data class UploadedAttachment(
    val id: String,
    val entityType: String, // "journal_entry" | "task"
    val entityId: String,
    val mediaType: String, // "PHOTO" | "AUDIO" | "VIDEO" | "PDF"
    val originalFilename: String,
    val contentType: String,
    val sizeBytes: Int,
    val caption: String,
    val fileUrl: String,
    val createdAt: String,
)

internal data class VoiceNoteItem(
    val id: String,
    val originalFilename: String,
    val sizeBytes: Int,
    val durationSeconds: Double? = null,
    val status: String, // "pending" | "processing" | "ready" | "failed"
    val transcript: String = "",
    val editedTranscript: String? = null,
    val effectiveTranscript: String = "",
    val errorMessage: String? = null,
    val linkedEntryId: String? = null,
    val linkedTaskId: String? = null,
    val audioUrl: String = "",
    val createdAt: String = "",
)

internal data class PendingCapture(
    val clientRef: String,
    val kind: String, // "attachment" | "voice_note"
    val localFilename: String,
    val originalFilename: String,
    val contentType: String,
    val entityType: String? = null,
    val entityId: String? = null,
    val caption: String = "",
    val durationSeconds: Double? = null,
)
