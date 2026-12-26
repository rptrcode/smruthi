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
import com.smruthijournal.books.BooksViewModel
import com.smruthijournal.books.InMemoryBooksRepository
import com.smruthijournal.books.RemoteBooksRepository
import com.smruthijournal.core.network.ApiClient
import com.smruthijournal.habits.HabitsApi
import com.smruthijournal.habits.HabitsViewModel
import com.smruthijournal.habits.InMemoryHabitsRepository
import com.smruthijournal.habits.RemoteHabitsRepository
import com.smruthijournal.journal.InMemoryJournalRepository
import com.smruthijournal.journal.JournalApi
import com.smruthijournal.journal.JournalViewModel
import com.smruthijournal.journal.RemoteJournalRepository
import com.smruthijournal.media.MediaApi
import com.smruthijournal.media.MediaViewModel
import com.smruthijournal.media.PendingCaptureStore
import com.smruthijournal.navigation.SmruthiAppShell
import com.smruthijournal.records.InMemoryRecordsRepository
import com.smruthijournal.records.RecordsApi
import com.smruthijournal.records.RecordsViewModel
import com.smruthijournal.records.RemoteRecordsRepository
import com.smruthijournal.search.SearchApi
import com.smruthijournal.search.SearchViewModel
import com.smruthijournal.settings.InMemorySettingsRepository
import com.smruthijournal.settings.RemoteSettingsRepository
import com.smruthijournal.settings.SettingsApi
import com.smruthijournal.settings.SettingsViewModel
import com.smruthijournal.tasks.InMemoryTasksRepository
import com.smruthijournal.tasks.RemoteTasksRepository
import com.smruthijournal.tasks.TasksApi
import com.smruthijournal.tasks.TasksViewModel
import com.smruthijournal.ui.theme.SmruthiTheme
import java.io.File

class MainActivity : FragmentActivity() {
    private val sharedApiClient by lazy {
        BuildConfig.API_BASE_URL.takeIf { it.isNotBlank() }?.let { ApiClient(it) }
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
                val repo = sharedApiClient?.let { RemoteJournalRepository(JournalApi(it)) }
                    ?: InMemoryJournalRepository()
                JournalViewModel(repo)
            }
        }
    }

    private val tasksViewModel by viewModels<TasksViewModel> {
        viewModelFactory {
            initializer {
                val repo = sharedApiClient?.let { RemoteTasksRepository(TasksApi(it)) }
                    ?: InMemoryTasksRepository()
                TasksViewModel(repo)
            }
        }
    }

    private val habitsViewModel by viewModels<HabitsViewModel> {
        viewModelFactory {
            initializer {
                val repo = sharedApiClient?.let { RemoteHabitsRepository(HabitsApi(it)) }
                    ?: InMemoryHabitsRepository()
                HabitsViewModel(repo)
            }
        }
    }

    private val recordsViewModel by viewModels<RecordsViewModel> {
        viewModelFactory {
            initializer {
                val repo = sharedApiClient?.let { RemoteRecordsRepository(RecordsApi(it)) }
                    ?: InMemoryRecordsRepository()
                RecordsViewModel(repo)
            }
        }
    }

    private val booksViewModel by viewModels<BooksViewModel> {
        viewModelFactory {
            initializer {
                val repo = sharedApiClient?.let { RemoteBooksRepository(BooksApi(it)) }
                    ?: InMemoryBooksRepository()
                BooksViewModel(repo)
            }
        }
    }

    private val searchViewModel by viewModels<SearchViewModel> {
        viewModelFactory {
            initializer {
                SearchViewModel(sharedApiClient?.let { SearchApi(it) })
            }
        }
    }

    private val settingsViewModel by viewModels<SettingsViewModel> {
        viewModelFactory {
            initializer {
                val repo = sharedApiClient?.let { RemoteSettingsRepository(SettingsApi(it)) }
                    ?: InMemorySettingsRepository()
                SettingsViewModel(repo)
            }
        }
    }

    private val mediaViewModel by viewModels<MediaViewModel> {
        viewModelFactory {
            initializer {
                val mediaApi = sharedApiClient?.let { MediaApi(it) }
                val pendingStore = PendingCaptureStore(File(applicationContext.filesDir, "pending_uploads"))
                MediaViewModel(mediaApi, pendingStore)
            }
        }
    }

    private fun refreshAllFeatureData() {
        journalViewModel.refreshFromBackend()
        recordsViewModel.refresh()
        booksViewModel.refresh()
        tasksViewModel.refresh()
        habitsViewModel.refresh()
        settingsViewModel.refresh()
        mediaViewModel.refreshAll()
    }

    private fun promptBiometricUnlock() {
        val authenticators = BiometricManager.Authenticators.BIOMETRIC_WEAK or
            BiometricManager.Authenticators.DEVICE_CREDENTIAL
        val manager = BiometricManager.from(this)
        if (manager.canAuthenticate(authenticators) != BiometricManager.BIOMETRIC_SUCCESS) {
            // Device has no lock screen configured -> unlock saved Keystore session directly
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
        setContent {
            SmruthiTheme {
                val authState by authViewModel.state.collectAsStateWithLifecycle()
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
                        authEnforced = authState.authEnforced,
                        onSignOut = authViewModel::signOut,
                    )
                }
            }
        }
    }
}
