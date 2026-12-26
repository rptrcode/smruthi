package com.smruthijournal.media

import android.Manifest
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.core.content.FileProvider
import java.io.File
import androidx.compose.foundation.Image
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import com.smruthijournal.ui.components.SmruthiCard
import java.io.ByteArrayOutputStream

/** Reusable photo capture/gallery picker + thumbnail strip for Journal Entries and Tasks. */
@Composable
internal fun EntityPhotosSection(
    entityType: String,
    entityId: String,
    attachments: List<UploadedAttachment>,
    previews: Map<String, ImageBitmap>,
    onLoadAttachments: () -> Unit,
    onUploadPhoto: (filename: String, contentType: String, bytes: ByteArray) -> Unit,
    onDeleteAttachment: (UploadedAttachment) -> Unit,
) {
    val context = LocalContext.current

    LaunchedEffect(entityType, entityId) {
        onLoadAttachments()
    }

    val galleryLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.GetContent(),
    ) { uri ->
        if (uri != null) {
            val bytes = runCatching {
                context.contentResolver.openInputStream(uri)?.use { it.readBytes() }
            }.getOrNull()
            if (bytes != null && bytes.isNotEmpty()) {
                val mime = context.contentResolver.getType(uri) ?: "image/jpeg"
                onUploadPhoto("gallery_${System.currentTimeMillis()}.jpg", mime, bytes)
            }
        }
    }

    var pendingCameraPath by rememberSaveable { mutableStateOf<String?>(null) }
    var captureError by remember { mutableStateOf<String?>(null) }

    val cameraLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.TakePicture(),
    ) { saved: Boolean ->
        val path = pendingCameraPath
        pendingCameraPath = null
        if (!saved || path.isNullOrBlank()) {
            if (path != null) runCatching { File(path).delete() }
            return@rememberLauncherForActivityResult
        }
        val file = File(path)
        val bytes = runCatching { decodeAndCompressCameraPhoto(file) }.getOrNull()
        runCatching { file.delete() }
        if (bytes != null && bytes.isNotEmpty()) {
            captureError = null
            onUploadPhoto("camera_${System.currentTimeMillis()}.jpg", "image/jpeg", bytes)
        } else {
            captureError = "Could not read photo from camera. Please try again."
        }
    }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = "Photos (${attachments.size})",
                style = MaterialTheme.typography.titleSmall,
                color = MaterialTheme.colorScheme.onSurface,
            )
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(
                    onClick = {
                        captureError = null
                        val launched = runCatching {
                            val dir = File(context.cacheDir, "camera").apply { mkdirs() }
                            val photoFile = File(dir, "capture_${System.currentTimeMillis()}.jpg")
                            val uri = FileProvider.getUriForFile(
                                context,
                                "${context.packageName}.fileprovider",
                                photoFile,
                            )
                            pendingCameraPath = photoFile.absolutePath
                            cameraLauncher.launch(uri)
                        }.isSuccess
                        if (!launched) {
                            pendingCameraPath = null
                            captureError = "Unable to open camera on this device."
                        }
                    },
                    shape = RoundedCornerShape(10.dp),
                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                ) {
                    Text("Camera", style = MaterialTheme.typography.labelSmall)
                }
                OutlinedButton(
                    onClick = {
                        captureError = null
                        galleryLauncher.launch("image/*")
                    },
                    shape = RoundedCornerShape(10.dp),
                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                ) {
                    Text("Gallery", style = MaterialTheme.typography.labelSmall)
                }
            }
        }
        captureError?.let { err ->
            Text(
                text = err,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.error,
            )
        }

        if (attachments.isNotEmpty()) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                attachments.forEach { att ->
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        val img = previews[att.id]
                        Box(
                            modifier = Modifier
                                .size(92.dp)
                                .clip(RoundedCornerShape(12.dp)),
                            contentAlignment = Alignment.Center,
                        ) {
                            if (img != null) {
                                Image(
                                    bitmap = img,
                                    contentDescription = att.originalFilename,
                                    contentScale = ContentScale.Crop,
                                    modifier = Modifier.size(92.dp),
                                )
                            } else {
                                Surface(
                                    modifier = Modifier.size(92.dp),
                                    color = MaterialTheme.colorScheme.surfaceVariant,
                                ) {
                                    Box(contentAlignment = Alignment.Center) {
                                        Text(
                                            text = att.mediaType,
                                            style = MaterialTheme.typography.labelSmall,
                                        )
                                    }
                                }
                            }
                        }
                        TextButton(
                            onClick = { onDeleteAttachment(att) },
                            contentPadding = PaddingValues(horizontal = 6.dp, vertical = 0.dp),
                        ) {
                            Text("Remove", style = MaterialTheme.typography.labelSmall, color = Color(0xFFDC2626))
                        }
                    }
                }
            }
        }
    }
}

/** Bottom sheet for recording voice notes, reviewing/editing transcripts, and saving to Journal or Tasks. */
@Composable
internal fun VoiceNotesSheetContent(
    state: MediaUiState,
    onRecordingFinished: (RecordedAudio) -> Unit,
    onRefresh: () -> Unit,
    onSaveTranscript: (String, String) -> Unit,
    onRetryTranscription: (String) -> Unit,
    onPromoteToJournal: (String) -> Unit,
    onPromoteToTask: (String) -> Unit,
) {
    val context = LocalContext.current
    val recorder = remember { VoiceRecorderHelper(context) }
    var isRecording by remember { mutableStateOf(false) }
    var permissionDenied by remember { mutableStateOf(false) }

    DisposableEffect(Unit) {
        onDispose { recorder.stopSilently() }
    }

    val micPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission(),
    ) { granted ->
        if (granted) {
            permissionDenied = false
            isRecording = recorder.start()
        } else {
            permissionDenied = true
        }
    }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 20.dp)
            .padding(bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = "Voice Notes",
                style = MaterialTheme.typography.titleLarge,
                color = MaterialTheme.colorScheme.onSurface,
            )
            TextButton(onClick = onRefresh) { Text("Refresh") }
        }

        // Record / Stop primary action
        Button(
            onClick = {
                if (isRecording) {
                    val audio = recorder.stop()
                    isRecording = false
                    if (audio != null) onRecordingFinished(audio)
                } else {
                    val hasPerm = ContextCompat.checkSelfPermission(
                        context,
                        Manifest.permission.RECORD_AUDIO,
                    ) == PackageManager.PERMISSION_GRANTED
                    if (hasPerm) {
                        isRecording = recorder.start()
                    } else {
                        micPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
                    }
                }
            },
            shape = RoundedCornerShape(14.dp),
            colors = if (isRecording) {
                ButtonDefaults.buttonColors(containerColor = Color(0xFFDC2626), contentColor = Color.White)
            } else {
                ButtonDefaults.buttonColors()
            },
            modifier = Modifier
                .fillMaxWidth()
                .height(48.dp),
        ) {
            Text(
                text = if (isRecording) "Stop & Upload Recording" else "Start Voice Recording",
                style = MaterialTheme.typography.labelLarge,
            )
        }

        if (permissionDenied) {
            Text(
                text = "Microphone permission is required to record voice notes.",
                style = MaterialTheme.typography.bodySmall,
                color = Color(0xFFDC2626),
            )
        }

        state.statusMessage?.let { msg ->
            Text(
                text = msg,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.primary,
            )
        }

        if (state.pendingCount > 0) {
            Text(
                text = "${state.pendingCount} offline capture(s) queued locally for sync.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.secondary,
            )
        }

        if (state.voiceNotes.isEmpty()) {
            Text(
                text = "Recorded voice notes are saved to disk first, transcribed locally, and can be edited before saving to Journal or Tasks.",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        } else {
            LazyColumn(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = 360.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                items(state.voiceNotes, key = { it.id }) { note ->
                    VoiceNoteCard(
                        note = note,
                        onSaveTranscript = { text -> onSaveTranscript(note.id, text) },
                        onRetry = { onRetryTranscription(note.id) },
                        onPromoteToJournal = { onPromoteToJournal(note.id) },
                        onPromoteToTask = { onPromoteToTask(note.id) },
                    )
                }
            }
        }
    }
}

@Composable
private fun VoiceNoteCard(
    note: VoiceNoteItem,
    onSaveTranscript: (String) -> Unit,
    onRetry: () -> Unit,
    onPromoteToJournal: () -> Unit,
    onPromoteToTask: () -> Unit,
) {
    var draft by remember(note.id, note.effectiveTranscript) {
        mutableStateOf(note.effectiveTranscript)
    }

    SmruthiCard(contentPadding = PaddingValues(12.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = note.originalFilename,
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurface,
            )
            Surface(
                shape = RoundedCornerShape(999.dp),
                color = MaterialTheme.colorScheme.primaryContainer,
            ) {
                Text(
                    text = note.status.uppercase(),
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp),
                )
            }
        }

        note.errorMessage?.let { err ->
            Text(
                text = err,
                style = MaterialTheme.typography.bodySmall,
                color = Color(0xFFDC2626),
            )
            OutlinedButton(
                onClick = onRetry,
                shape = RoundedCornerShape(10.dp),
                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
            ) {
                Text("Retry Transcription", style = MaterialTheme.typography.labelSmall)
            }
        }

        OutlinedTextField(
            value = draft,
            onValueChange = { draft = it },
            label = { Text("Transcript (editable)") },
            minLines = 2,
            maxLines = 4,
            shape = RoundedCornerShape(12.dp),
            modifier = Modifier.fillMaxWidth(),
        )

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            OutlinedButton(
                onClick = { onSaveTranscript(draft) },
                shape = RoundedCornerShape(10.dp),
                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
            ) {
                Text("Save Text", style = MaterialTheme.typography.labelSmall)
            }
            OutlinedButton(
                onClick = onPromoteToJournal,
                shape = RoundedCornerShape(10.dp),
                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
            ) {
                Text("→ Journal", style = MaterialTheme.typography.labelSmall)
            }
            OutlinedButton(
                onClick = onPromoteToTask,
                shape = RoundedCornerShape(10.dp),
                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
            ) {
                Text("→ Task", style = MaterialTheme.typography.labelSmall)
            }
        }
    }
}

private fun decodeAndCompressCameraPhoto(file: File, maxDimension: Int = 2048): ByteArray? {
    if (!file.exists() || file.length() == 0L) return null
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeFile(file.absolutePath, bounds)
    if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
        return file.readBytes().takeIf { it.isNotEmpty() }
    }
    var sampleSize = 1
    while (bounds.outWidth / sampleSize > maxDimension || bounds.outHeight / sampleSize > maxDimension) {
        sampleSize *= 2
    }
    val decodeOpts = BitmapFactory.Options().apply { inSampleSize = sampleSize }
    val bitmap = BitmapFactory.decodeFile(file.absolutePath, decodeOpts)
        ?: return file.readBytes().takeIf { it.isNotEmpty() }
    val out = ByteArrayOutputStream()
    bitmap.compress(Bitmap.CompressFormat.JPEG, 85, out)
    bitmap.recycle()
    return out.toByteArray()
}
