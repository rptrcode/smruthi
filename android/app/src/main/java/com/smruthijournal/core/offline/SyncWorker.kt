package com.smruthijournal.core.offline

import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import com.smruthijournal.BuildConfig
import com.smruthijournal.auth.KeystoreSessionStore
import com.smruthijournal.core.network.ApiClient
import com.smruthijournal.media.MediaApi
import com.smruthijournal.media.PendingCaptureStore
import java.io.File

/**
 * Background WorkManager worker that flushes queued offline mutations and pending media captures
 * automatically once Android reports an active network connection.
 */
internal class SyncWorker(
    appContext: Context,
    params: WorkerParameters,
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val baseUrl = BuildConfig.API_BASE_URL
        if (baseUrl.isBlank()) return Result.success()

        val client = ApiClient(baseUrl).apply {
            bearerToken = KeystoreSessionStore(applicationContext).readToken()
        }

        val healthy = runCatching {
            client.getJson("/api/health").optString("status") == "ok"
        }.getOrDefault(false)
        if (!healthy) return Result.retry()

        val db = LocalDatabase.getInstance(applicationContext)
        val outbox = SqliteOutboxStore(db)
        val replay = OutboxReplayer(outbox) { op ->
            client.executeRaw(op.method, op.path, op.bodyJson)
        }.replayAll()

        if (replay.authRequired) {
            // Wait for user to re-authenticate in the app
            return Result.success()
        }
        if (replay.remaining > 0) {
            return Result.retry()
        }

        // Flush queued photos & voice notes once entity creates are on the server
        val pendingStore = PendingCaptureStore(File(applicationContext.filesDir, "pending_uploads"))
        val mediaApi = MediaApi(client)
        val queuedMedia = pendingStore.list()
        var mediaFailures = 0
        for (item in queuedMedia) {
            val bytes = pendingStore.readBytes(item) ?: continue
            val ok = runCatching {
                if (item.kind == "attachment" && item.entityType != null && item.entityId != null) {
                    mediaApi.uploadAttachment(
                        entityType = item.entityType,
                        entityId = item.entityId,
                        filename = item.originalFilename,
                        contentType = item.contentType,
                        bytes = bytes,
                        caption = item.caption,
                        clientRef = item.clientRef,
                    )
                } else if (item.kind == "voice_note") {
                    mediaApi.uploadVoiceNote(
                        filename = item.originalFilename,
                        contentType = item.contentType,
                        bytes = bytes,
                        durationSeconds = item.durationSeconds,
                        clientRef = item.clientRef,
                    )
                }
            }.isSuccess
            if (ok) {
                pendingStore.remove(item.clientRef)
            } else {
                mediaFailures++
            }
        }

        return if (mediaFailures > 0) Result.retry() else Result.success()
    }
}
