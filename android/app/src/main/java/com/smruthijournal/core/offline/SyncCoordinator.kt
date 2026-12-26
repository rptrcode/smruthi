package com.smruthijournal.core.offline

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import com.smruthijournal.core.network.ApiClient
import com.smruthijournal.core.network.ApiHttpException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.util.concurrent.TimeUnit

internal data class OutboxReplayResult(
    val succeeded: Int,
    val remaining: Int,
    val authRequired: Boolean = false,
    val lastError: String? = null,
)

/**
 * Pure FIFO replayer for queued offline mutations.
 * - Network / 5xx errors stop replay and leave remaining ops intact in FIFO order.
 * - 401 pauses replay and signals authRequired without dropping queued ops.
 * - 404 on DELETE (or 409 on duplicate create) is treated as already reconciled.
 */
internal class OutboxReplayer(
    private val outbox: OutboxStore,
    private val executor: suspend (OutboxOp) -> Unit,
) {
    suspend fun replayAll(): OutboxReplayResult {
        val pending = outbox.listPending()
        var succeeded = 0
        for (op in pending) {
            try {
                executor(op)
                outbox.remove(op.opId)
                succeeded++
            } catch (http: ApiHttpException) {
                when (http.statusCode) {
                    401 -> return OutboxReplayResult(
                        succeeded = succeeded,
                        remaining = outbox.count(),
                        authRequired = true,
                        lastError = "Authentication required",
                    )
                    404 -> {
                        if (op.method == "DELETE") {
                            outbox.remove(op.opId)
                            succeeded++
                        } else {
                            // Entity deleted remotely; drop stale update rather than blocking queue forever
                            outbox.remove(op.opId)
                            succeeded++
                        }
                    }
                    409 -> {
                        // Already exists on server (e.g., unique name conflict on retry)
                        outbox.remove(op.opId)
                        succeeded++
                    }
                    in 400..499 -> {
                        // Unrecoverable client validation error; drop so queue is not permanently wedged
                        outbox.remove(op.opId)
                    }
                    else -> {
                        return OutboxReplayResult(
                            succeeded = succeeded,
                            remaining = outbox.count(),
                            lastError = http.message,
                        )
                    }
                }
            } catch (err: Exception) {
                return OutboxReplayResult(
                    succeeded = succeeded,
                    remaining = outbox.count(),
                    lastError = err.message ?: "Server unreachable",
                )
            }
        }
        return OutboxReplayResult(succeeded = succeeded, remaining = outbox.count())
    }
}

internal data class SyncUiState(
    val connected: Boolean = false,
    val isSyncing: Boolean = false,
    val pendingOpsCount: Int = 0,
    val pendingMediaCount: Int = 0,
    val authRequired: Boolean = false,
    val lastSyncedAtMs: Long? = null,
    val baseUrl: String = "",
    val message: String = "Checking server…",
) {
    val totalPendingCount: Int get() = pendingOpsCount + pendingMediaCount
}

/**
 * Coordinates offline-first synchronization across all feature repositories and pending media uploads.
 * Automatically triggers sync when connectivity returns and schedules background WorkManager retries.
 */
internal class SyncCoordinator(
    private val context: Context,
    private val apiClient: ApiClient?,
    private val outbox: OutboxStore,
    private val getPendingMediaCount: () -> Int,
    private val flushMedia: suspend () -> Unit,
    private val pullAllFeatures: suspend () -> Unit,
) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val syncMutex = Mutex()
    private val _state = MutableStateFlow(
        SyncUiState(
            pendingOpsCount = runCatching { outbox.count() }.getOrDefault(0),
            pendingMediaCount = runCatching { getPendingMediaCount() }.getOrDefault(0),
            baseUrl = apiClient?.baseUrl.orEmpty(),
            message = if (apiClient != null) "Ready to sync" else "Offline local mode",
        ),
    )
    val state: StateFlow<SyncUiState> = _state.asStateFlow()

    private var networkCallback: ConnectivityManager.NetworkCallback? = null

    fun startNetworkMonitoring() {
        if (apiClient == null || networkCallback != null) return
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return
        val callback = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) {
                triggerSync()
            }

            override fun onCapabilitiesChanged(network: Network, caps: NetworkCapabilities) {
                if (caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)) {
                    if (!_state.value.connected || outbox.count() > 0 || getPendingMediaCount() > 0) {
                        triggerSync()
                    }
                }
            }
        }
        val request = NetworkRequest.Builder()
            .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
            .build()
        runCatching {
            cm.registerNetworkCallback(request, callback)
            networkCallback = callback
        }
    }

    fun stopNetworkMonitoring() {
        val cb = networkCallback ?: return
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return
        runCatching { cm.unregisterNetworkCallback(cb) }
        networkCallback = null
    }

    fun notifyLocalChange() {
        val ops = runCatching { outbox.count() }.getOrDefault(0)
        val media = runCatching { getPendingMediaCount() }.getOrDefault(0)
        _state.update {
            it.copy(
                pendingOpsCount = ops,
                pendingMediaCount = media,
                message = if (it.connected) "Syncing changes…" else "Offline · ${ops + media} pending",
            )
        }
        scheduleBackgroundSync(context)
        triggerSync()
    }

    fun triggerSync() {
        scope.launch { syncNow() }
    }

    suspend fun syncNow() {
        val client = apiClient ?: return
        syncMutex.withLock {
            _state.update {
                it.copy(
                    isSyncing = true,
                    pendingOpsCount = outbox.count(),
                    pendingMediaCount = getPendingMediaCount(),
                )
            }

            // 1. Health check
            val healthy = runCatching {
                client.getJson("/api/health").optString("status") == "ok"
            }.getOrDefault(false)

            if (!healthy) {
                val ops = outbox.count()
                val media = getPendingMediaCount()
                if (ops + media > 0) scheduleBackgroundSync(context)
                _state.update {
                    it.copy(
                        connected = false,
                        isSyncing = false,
                        pendingOpsCount = ops,
                        pendingMediaCount = media,
                        message = if (ops + media > 0) {
                            "Offline · ${ops + media} change(s) queued"
                        } else {
                            "Offline · using local cache"
                        },
                    )
                }
                return
            }

            // 2. Replay FIFO outbox
            val replayer = OutboxReplayer(outbox) { op ->
                client.executeRaw(op.method, op.path, op.bodyJson)
            }
            val replay = withContext(Dispatchers.IO) { replayer.replayAll() }
            if (replay.authRequired) {
                _state.update {
                    it.copy(
                        connected = true,
                        isSyncing = false,
                        authRequired = true,
                        pendingOpsCount = replay.remaining,
                        pendingMediaCount = getPendingMediaCount(),
                        message = "Sign in required to sync ${replay.remaining} pending change(s)",
                    )
                }
                return
            }

            // 3. Flush queued photos & voice notes after entity creates have synced
            if (replay.remaining == 0) {
                runCatching { flushMedia() }
            }

            // 4. Pull fresh server state only when outbox is empty so local edits are never clobbered
            var pullError: String? = null
            if (outbox.count() == 0) {
                runCatching { pullAllFeatures() }.onFailure { err ->
                    pullError = err.message
                }
            }

            val remainingOps = outbox.count()
            val remainingMedia = getPendingMediaCount()
            val totalRemaining = remainingOps + remainingMedia
            if (totalRemaining > 0) {
                scheduleBackgroundSync(context)
            }

            _state.update {
                it.copy(
                    connected = replay.lastError == null && pullError == null,
                    isSyncing = false,
                    authRequired = false,
                    pendingOpsCount = remainingOps,
                    pendingMediaCount = remainingMedia,
                    lastSyncedAtMs = if (totalRemaining == 0 && pullError == null) {
                        System.currentTimeMillis()
                    } else {
                        it.lastSyncedAtMs
                    },
                    message = when {
                        totalRemaining > 0 -> "Pending sync: $totalRemaining item(s)"
                        pullError != null -> "Connected · refresh partial ($pullError)"
                        replay.succeeded > 0 -> "Synced ${replay.succeeded} offline change(s)"
                        else -> "Connected · all synced"
                    },
                )
            }
        }
    }

    companion object {
        private const val WORK_NAME = "smruthi_offline_sync"

        fun scheduleBackgroundSync(context: Context) {
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()
            val request = OneTimeWorkRequestBuilder<SyncWorker>()
                .setConstraints(constraints)
                .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 15, TimeUnit.SECONDS)
                .build()
            runCatching {
                WorkManager.getInstance(context.applicationContext)
                    .enqueueUniqueWork(WORK_NAME, ExistingWorkPolicy.REPLACE, request)
            }
        }
    }
}
