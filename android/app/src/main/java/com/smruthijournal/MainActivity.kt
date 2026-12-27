package com.smruthijournal

import android.os.Bundle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.compose.runtime.getValue
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import com.smruthijournal.auth.AuthApi
import com.smruthijournal.auth.AuthViewModel
import com.smruthijournal.auth.KeystoreSessionStore
import com.smruthijournal.auth.OwnerAuthScreen
import com.smruthijournal.books.BooksApi
import com.smruthijournal.books.BooksRepository
import com.smruthijournal.books.BooksViewModel
import com.smruthijournal.books.InMemoryBooksRepository
import com.smruthijournal.books.RemoteBooksRepository
import com.smruthijournal.core.network.ApiClient
import com.smruthijournal.core.offline.LocalDatabase
import com.smruthijournal.core.offline.SqliteCacheStore
import com.smruthijournal.core.offline.SqliteOutboxStore
import com.smruthijournal.core.offline.SyncCoordinator
import com.smruthijournal.habits.HabitsApi
import com.smruthijournal.habits.HabitsRepository
import com.smruthijournal.habits.HabitsViewModel
import com.smruthijournal.habits.InMemoryHabitsRepository
import com.smruthijournal.habits.RemoteHabitsRepository
import com.smruthijournal.journal.InMemoryJournalRepository
import com.smruthijournal.journal.JournalApi
import com.smruthijournal.journal.JournalRepository
import com.smruthijournal.journal.JournalViewModel
import com.smruthijournal.journal.LocationDetector
import com.smruthijournal.journal.RemoteJournalRepository
import com.smruthijournal.media.MediaApi
import com.smruthijournal.media.MediaViewModel
import com.smruthijournal.media.PendingCaptureStore
import com.smruthijournal.navigation.SmruthiAppShell
import com.smruthijournal.records.InMemoryRecordsRepository
import com.smruthijournal.records.RecordsApi
import com.smruthijournal.records.RecordsRepository
import com.smruthijournal.records.RecordsViewModel
import com.smruthijournal.records.RemoteRecordsRepository
import com.smruthijournal.search.LocalUniversalSearcher
import com.smruthijournal.search.SearchApi
import com.smruthijournal.search.SearchViewModel
import com.smruthijournal.settings.InMemorySettingsRepository
import com.smruthijournal.settings.RemoteSettingsRepository
import com.smruthijournal.settings.SettingsApi
import com.smruthijournal.settings.SettingsRepository
import com.smruthijournal.settings.SettingsViewModel
import com.smruthijournal.tasks.InMemoryTasksRepository
import com.smruthijournal.tasks.RemoteTasksRepository
import com.smruthijournal.tasks.TasksApi
import com.smruthijournal.tasks.TasksRepository
import com.smruthijournal.tasks.TasksViewModel
import com.smruthijournal.ui.theme.SmruthiTheme
import java.io.File

class MainActivity : FragmentActivity() {
    private val sharedApiClient by lazy {
        BuildConfig.API_BASE_URL.takeIf { it.isNotBlank() }?.let { ApiClient(it) }
    }

    private val localDb by lazy { LocalDatabase.getInstance(applicationContext) }
    private val cacheStore by lazy { SqliteCacheStore(localDb) }
    private val outboxStore by lazy { SqliteOutboxStore(localDb) }
    private val pendingCaptureStore by lazy {
        PendingCaptureStore(File(applicationContext.filesDir, "pending_uploads"))
    }

    private val journalRepo: JournalRepository by lazy {
        sharedApiClient?.let {
            RemoteJournalRepository(
                api = JournalApi(it),
                cache = cacheStore,
                outbox = outboxStore,
                onLocalMutation = { syncCoordinator.notifyLocalChange() },
            )
        } ?: InMemoryJournalRepository()
    }

    private val recordsRepo: RecordsRepository by lazy {
        sharedApiClient?.let {
            RemoteRecordsRepository(
                api = RecordsApi(it),
                cache = cacheStore,
                outbox = outboxStore,
                onLocalMutation = { syncCoordinator.notifyLocalChange() },
            )
        } ?: InMemoryRecordsRepository()
    }

    private val booksRepo: BooksRepository by lazy {
        sharedApiClient?.let {
            RemoteBooksRepository(
                api = BooksApi(it),
                cache = cacheStore,
                outbox = outboxStore,
                onLocalMutation = { syncCoordinator.notifyLocalChange() },
            )
        } ?: InMemoryBooksRepository()
    }

    private val tasksRepo: TasksRepository by lazy {
        sharedApiClient?.let {
            RemoteTasksRepository(
                api = TasksApi(it),
                cache = cacheStore,
                outbox = outboxStore,
                onLocalMutation = { syncCoordinator.notifyLocalChange() },
            )
        } ?: InMemoryTasksRepository()
    }

    private val habitsRepo: HabitsRepository by lazy {
        sharedApiClient?.let {
            RemoteHabitsRepository(
                api = HabitsApi(it),
                cache = cacheStore,
                outbox = outboxStore,
                onLocalMutation = { syncCoordinator.notifyLocalChange() },
            )
        } ?: InMemoryHabitsRepository()
    }

    private val settingsRepo: SettingsRepository by lazy {
        sharedApiClient?.let {
            RemoteSettingsRepository(
                api = SettingsApi(it),
                cache = cacheStore,
                outbox = outboxStore,
                onLocalMutation = { syncCoordinator.notifyLocalChange() },
            )
        } ?: InMemorySettingsRepository()
    }

    private val syncCoordinator: SyncCoordinator by lazy {
        SyncCoordinator(
            context = applicationContext,
            apiClient = sharedApiClient,
            outbox = outboxStore,
            getPendingMediaCount = { pendingCaptureStore.list().size },
            flushMedia = { mediaViewModel.flushPendingUploadsNow() },
            pullAllFeatures = {
                journalRepo.refresh()
                recordsRepo.refresh()
                booksRepo.refresh()
                tasksRepo.refresh()
                habitsRepo.refresh()
                settingsRepo.refresh()
                mediaViewModel.refreshVoiceNotes()
            },
        )
    }

    private val authViewModel by viewModels<AuthViewModel> {
        viewModelFactory {
            initializer {
                AuthViewModel(
                    apiClient = sharedApiClient,
                    authApi = sharedApiClient?.let { AuthApi(it) },
                    sessionStore = KeystoreSessionStore(applicationContext),
                )
            }
        }
    }

    private val journalViewModel by viewModels<JournalViewModel> {
        viewModelFactory {
            initializer {
                JournalViewModel(journalRepo, LocationDetector(applicationContext)::detect) { query ->
                    val client = sharedApiClient ?: error("Server connection unavailable")
                    JournalApi(client).searchCities(query)
                }
            }
        }
    }

    private val tasksViewModel by viewModels<TasksViewModel> {
        viewModelFactory { initializer { TasksViewModel(tasksRepo) } }
    }

    private val habitsViewModel by viewModels<HabitsViewModel> {
        viewModelFactory { initializer { HabitsViewModel(habitsRepo) } }
    }

    private val recordsViewModel by viewModels<RecordsViewModel> {
        viewModelFactory { initializer { RecordsViewModel(recordsRepo) } }
    }

    private val booksViewModel by viewModels<BooksViewModel> {
        viewModelFactory { initializer { BooksViewModel(booksRepo) } }
    }

    private val searchViewModel by viewModels<SearchViewModel> {
        viewModelFactory {
            initializer {
                val localSearcher = LocalUniversalSearcher(
                    getJournalEntries = { journalRepo.entries.value.filter { it.trashedAtMs == null } },
                    getRecords = { recordsRepo.records.value },
                    getBooks = { booksRepo.books.value },
                    getTasks = { tasksRepo.tasks.value },
                    getHabits = { habitsRepo.habits.value },
                )
                SearchViewModel(
                    api = sharedApiClient?.let { SearchApi(it) },
                    localSearcher = localSearcher,
                )
            }
        }
    }

    private val settingsViewModel by viewModels<SettingsViewModel> {
        viewModelFactory { initializer { SettingsViewModel(settingsRepo) } }
    }

    private val mediaViewModel by viewModels<MediaViewModel> {
        viewModelFactory {
            initializer {
                val mediaApi = sharedApiClient?.let { MediaApi(it) }
                MediaViewModel(
                    api = mediaApi,
                    pendingStore = pendingCaptureStore,
                    onMediaQueued = { syncCoordinator.notifyLocalChange() },
                    onJournalPhotoSaved = { journalViewModel.refreshFromBackend() },
                )
            }
        }
    }

    private fun refreshAllFeatureData() {
        syncCoordinator.triggerSync()
    }

    private fun promptBiometricUnlock() {
        val authenticators = BiometricManager.Authenticators.BIOMETRIC_WEAK or
            BiometricManager.Authenticators.DEVICE_CREDENTIAL
        val manager = BiometricManager.from(this)
        if (manager.canAuthenticate(authenticators) != BiometricManager.BIOMETRIC_SUCCESS) {
            authViewModel.unlockWithSavedSession(::refreshAllFeatureData)
            return
        }
        val executor = ContextCompat.getMainExecutor(this)
        val prompt = BiometricPrompt(
            this,
            executor,
            object : BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                    authViewModel.unlockWithSavedSession(::refreshAllFeatureData)
                }
            },
        )
        val info = BiometricPrompt.PromptInfo.Builder()
            .setTitle("Unlock Smruthi")
            .setSubtitle("Verify your identity to resume your owner session")
            .setAllowedAuthenticators(authenticators)
            .build()
        prompt.authenticate(info)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        syncCoordinator.startNetworkMonitoring()
        setContent {
            SmruthiTheme {
                val authState by authViewModel.state.collectAsStateWithLifecycle()
                val syncState by syncCoordinator.state.collectAsStateWithLifecycle()
                if (authState.authEnforced && !authState.isUnlocked) {
                    OwnerAuthScreen(
                        state = authState,
                        baseUrl = BuildConfig.API_BASE_URL,
                        onRequestBiometricUnlock = ::promptBiometricUnlock,
                        onSignIn = { password ->
                            authViewModel.signIn(password, ::refreshAllFeatureData)
                        },
                    )
                } else {
                    SmruthiAppShell(
                        journalViewModel = journalViewModel,
                        recordsViewModel = recordsViewModel,
                        booksViewModel = booksViewModel,
                        searchViewModel = searchViewModel,
                        tasksViewModel = tasksViewModel,
                        habitsViewModel = habitsViewModel,
                        settingsViewModel = settingsViewModel,
                        mediaViewModel = mediaViewModel,
                        syncState = syncState,
                        onSyncNow = ::refreshAllFeatureData,
                        authEnforced = authState.authEnforced,
                        onSignOut = authViewModel::signOut,
                    )
                }
            }
        }
    }

    override fun onResume() {
        super.onResume()
        syncCoordinator.triggerSync()
    }

    override fun onDestroy() {
        syncCoordinator.stopNetworkMonitoring()
        super.onDestroy()
    }
}
