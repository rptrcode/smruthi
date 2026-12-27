package com.smruthijournal.media

import android.util.Log
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.util.UUID

internal data class MediaUiState(
    val attachmentsByKey: Map<String, List<UploadedAttachment>> = emptyMap(),
    val previewsByAttachmentId: Map<String, ImageBitmap> = emptyMap(),
    val voiceNotes: List<VoiceNoteItem> = emptyList(),
    val pendingCount: Int = 0,
    val statusMessage: String? = null,
    val showVoiceSheet: Boolean = false,
) {
    fun attachmentsFor(entityType: String, entityId: String): List<UploadedAttachment> =
        attachmentsByKey["$entityType:$entityId"].orEmpty()
}

internal class MediaViewModel(
    private val api: MediaApi?,
    private val pendingStore: PendingCaptureStore,
    private val onMediaQueued: () -> Unit = {},
    private val onJournalPhotoSaved: () -> Unit = {},
) : ViewModel() {

    private val loadingPreviews = mutableSetOf<String>()
    private val _state = MutableStateFlow(MediaUiState(pendingCount = pendingStore.list().size))
    val state: StateFlow<MediaUiState> = _state.asStateFlow()

    init {
        refreshAll()
    }

    fun setVoiceSheetVisible(visible: Boolean) {
        _state.update { it.copy(showVoiceSheet = visible, statusMessage = null) }
        if (visible) refreshVoiceNotes()
    }

    fun refreshAll() {
        viewModelScope.launch {
            flushPendingUploads()
            refreshVoiceNotes()
        }
    }

    fun loadAttachments(entityType: String, entityId: String) {
        val remote = api ?: return
        viewModelScope.launch {
            runCatching { remote.listAttachments(entityType, entityId) }
                .onSuccess { list ->
                    _state.update {
                        it.copy(
                            attachmentsByKey = it.attachmentsByKey + ("$entityType:$entityId" to list),
                        )
                    }
                    list.filter { it.mediaType == "PHOTO" }.forEach { att ->
                        loadPreviewIfNeeded(att)
                    }
                }
        }
    }

    /** Refresh journal attachment metadata without downloading full photo files. */
    fun loadJournalAttachments() {
        val remote = api ?: return
        viewModelScope.launch {
            val previous = _state.value.attachmentsByKey
            try {
                val grouped = remote.listAttachments("journal_entry").groupBy { "journal_entry:${it.entityId}" }
                _state.update { state ->
                    val current = state.attachmentsByKey
                    val keys = (current.keys + grouped.keys).filter { it.startsWith("journal_entry:") }
                    val refreshed = current.toMutableMap()
                    for (key in keys) {
                        // Keep attachment changes that completed while the list request was in flight.
                        if (current[key] != previous[key]) continue
                        val attachments = grouped[key]
                        if (attachments == null) refreshed.remove(key) else refreshed[key] = attachments
                    }
                    state.copy(attachmentsByKey = refreshed)
                }
                grouped.values.flatten()
                    .filter { it.mediaType == "PHOTO" }
                    .forEach(::loadPreviewIfNeeded)
            } catch (error: CancellationException) {
                throw error
            } catch (error: Exception) {
                Log.w("SmruthiMedia", "Could not load journal attachments", error)
            }
        }
    }

    fun uploadPhoto(
        entityType: String,
        entityId: String,
        filename: String,
        contentType: String,
        bytes: ByteArray,
        caption: String = "",
    ) {
        val clientRef = "photo-${UUID.randomUUID()}"
        viewModelScope.launch {
            val remote = api
            if (remote != null) {
                val uploaded = runCatching {
                    remote.uploadAttachment(
                        entityType = entityType,
                        entityId = entityId,
                        filename = filename,
                        contentType = contentType,
                        bytes = bytes,
                        caption = caption,
                        clientRef = clientRef,
                    )
                }.getOrNull()

                if (uploaded != null) {
                    val key = "$entityType:$entityId"
                    _state.update { cur ->
                        val existing = cur.attachmentsByKey[key].orEmpty().filterNot { it.id == uploaded.id }
                        cur.copy(
                            attachmentsByKey = cur.attachmentsByKey + (key to (listOf(uploaded) + existing)),
                            statusMessage = "Photo saved to server",
                        )
                    }
                    loadPreviewIfNeeded(uploaded)
                    if (entityType == "journal_entry") onJournalPhotoSaved()
                    return@launch
                }
            }

            // Offline fallback: stage locally with clientRef for automatic retry on reconnect
            withContext(Dispatchers.IO) {
                pendingStore.enqueue(
                    PendingCapture(
                        clientRef = clientRef,
                        kind = "attachment",
                        localFilename = "$clientRef.jpg",
                        originalFilename = filename,
                        contentType = contentType,
                        entityType = entityType,
                        entityId = entityId,
                        caption = caption,
                    ),
                    bytes,
                )
            }
            _state.update {
                it.copy(
                    pendingCount = pendingStore.list().size,
                    statusMessage = "Server offline — photo queued locally for sync",
                )
            }
            onMediaQueued()
        }
    }

    fun deleteAttachment(att: UploadedAttachment) {
        val remote = api ?: return
        viewModelScope.launch {
            runCatching { remote.deleteAttachment(att.id) }
                .onSuccess {
                    val key = "${att.entityType}:${att.entityId}"
                    _state.update { cur ->
                        cur.copy(
                            attachmentsByKey = cur.attachmentsByKey + (
                                key to cur.attachmentsByKey[key].orEmpty().filterNot { it.id == att.id }
                            ),
                        )
                    }
                }
        }
    }

    fun uploadVoiceRecording(audio: RecordedAudio) {
        val clientRef = "voice-${UUID.randomUUID()}"
        viewModelScope.launch {
            val remote = api
            if (remote != null) {
                val uploaded = runCatching {
                    remote.uploadVoiceNote(
                        filename = audio.filename,
                        contentType = "audio/mp4",
                        bytes = audio.bytes,
                        durationSeconds = audio.durationSeconds,
                        clientRef = clientRef,
                    )
                }.getOrNull()

                if (uploaded != null) {
                    _state.update { it.copy(statusMessage = "Voice note uploaded & transcribing") }
                    refreshVoiceNotes()
                    return@launch
                }
            }

            withContext(Dispatchers.IO) {
                pendingStore.enqueue(
                    PendingCapture(
                        clientRef = clientRef,
                        kind = "voice_note",
                        localFilename = "$clientRef.m4a",
                        originalFilename = audio.filename,
                        contentType = "audio/mp4",
                        durationSeconds = audio.durationSeconds,
                    ),
                    audio.bytes,
                )
            }
            _state.update {
                it.copy(
                    pendingCount = pendingStore.list().size,
                    statusMessage = "Server offline — voice note queued locally for sync",
                )
            }
            onMediaQueued()
        }
    }

    fun refreshVoiceNotes() {
        val remote = api ?: return
        viewModelScope.launch {
            runCatching { remote.listVoiceNotes() }
                .onSuccess { list -> _state.update { it.copy(voiceNotes = list) } }
        }
    }

    fun updateTranscript(voiceNoteId: String, editedTranscript: String) {
        val remote = api ?: return
        viewModelScope.launch {
            runCatching { remote.updateTranscript(voiceNoteId, editedTranscript) }
                .onSuccess { updated ->
                    _state.update { cur ->
                        cur.copy(
                            voiceNotes = cur.voiceNotes.map { if (it.id == voiceNoteId) updated else it },
                            statusMessage = "Transcript saved",
                        )
                    }
                }
        }
    }

    fun retryTranscription(voiceNoteId: String) {
        val remote = api ?: return
        viewModelScope.launch {
            runCatching { remote.retryTranscription(voiceNoteId) }
                .onSuccess { updated ->
                    _state.update { cur ->
                        cur.copy(
                            voiceNotes = cur.voiceNotes.map { if (it.id == voiceNoteId) updated else it },
                        )
                    }
                }
        }
    }

    fun promoteToJournal(voiceNoteId: String, onCreated: () -> Unit) {
        val remote = api ?: return
        viewModelScope.launch {
            runCatching { remote.promoteToJournal(voiceNoteId) }
                .onSuccess { (updated, _) ->
                    _state.update { cur ->
                        cur.copy(
                            voiceNotes = cur.voiceNotes.map { if (it.id == voiceNoteId) updated else it },
                            statusMessage = "Saved as Journal entry",
                        )
                    }
                    onCreated()
                }
        }
    }

    fun promoteToTask(voiceNoteId: String, onCreated: () -> Unit) {
        val remote = api ?: return
        viewModelScope.launch {
            runCatching { remote.promoteToTask(voiceNoteId) }
                .onSuccess { (updated, _) ->
                    _state.update { cur ->
                        cur.copy(
                            voiceNotes = cur.voiceNotes.map { if (it.id == voiceNoteId) updated else it },
                            statusMessage = "Saved as Task",
                        )
                    }
                    onCreated()
                }
        }
    }

    fun flushPendingUploads() {
        viewModelScope.launch {
            flushPendingUploadsNow()
        }
    }

    suspend fun flushPendingUploadsNow() {
        val remote = api ?: return
        val queued = withContext(Dispatchers.IO) { pendingStore.list() }
        if (queued.isEmpty()) {
            _state.update { it.copy(pendingCount = 0) }
            return
        }
        var uploadedCount = 0
        for (item in queued) {
            val bytes = withContext(Dispatchers.IO) { pendingStore.readBytes(item) } ?: continue
            val ok = runCatching {
                if (item.kind == "attachment" && item.entityType != null && item.entityId != null) {
                    remote.uploadAttachment(
                        entityType = item.entityType,
                        entityId = item.entityId,
                        filename = item.originalFilename,
                        contentType = item.contentType,
                        bytes = bytes,
                        caption = item.caption,
                        clientRef = item.clientRef,
                    )
                } else if (item.kind == "voice_note") {
                    remote.uploadVoiceNote(
                        filename = item.originalFilename,
                        contentType = item.contentType,
                        bytes = bytes,
                        durationSeconds = item.durationSeconds,
                        clientRef = item.clientRef,
                    )
                }
            }.isSuccess
            if (ok) {
                withContext(Dispatchers.IO) { pendingStore.remove(item.clientRef) }
                uploadedCount++
            }
        }
        val remaining = withContext(Dispatchers.IO) { pendingStore.list().size }
        _state.update {
            it.copy(
                pendingCount = remaining,
                statusMessage = if (uploadedCount > 0) "Synced $uploadedCount queued capture(s)" else it.statusMessage,
            )
        }
        if (uploadedCount > 0) {
            refreshVoiceNotes()
            onJournalPhotoSaved()
        }
    }

    /** Load a shared thumbnail for a photo tile or attachment card. */
    fun loadPreviewIfNeeded(att: UploadedAttachment) {
        val remote = api ?: return
        if (_state.value.previewsByAttachmentId.containsKey(att.id) || !loadingPreviews.add(att.id)) return
        viewModelScope.launch {
            try {
                val bytes = remote.fetchFileBytes("/api/media/${att.id}/thumbnail?size=256")
                val bitmap = withContext(Dispatchers.Default) {
                    PhotoOrientation.decode(bytes, 512)?.asImageBitmap()
                }
                if (bitmap != null) {
                    _state.update { cur ->
                        cur.copy(previewsByAttachmentId = cur.previewsByAttachmentId + (att.id to bitmap))
                    }
                }
            } catch (error: CancellationException) {
                throw error
            } catch (error: Exception) {
                Log.w("SmruthiMedia", "Could not load attachment thumbnail", error)
            } finally {
                loadingPreviews.remove(att.id)
            }
        }
    }
}
