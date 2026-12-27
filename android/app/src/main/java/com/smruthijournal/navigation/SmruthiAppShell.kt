package com.smruthijournal.navigation

import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.smruthijournal.R
import com.smruthijournal.books.BooksScreen
import com.smruthijournal.books.BooksViewModel
import com.smruthijournal.core.offline.SyncUiState
import com.smruthijournal.habits.HabitsScreen
import com.smruthijournal.habits.HabitsViewModel
import com.smruthijournal.journal.JournalBook
import com.smruthijournal.journal.JournalScreen
import com.smruthijournal.journal.JournalViewModel
import com.smruthijournal.media.MediaViewModel
import com.smruthijournal.media.VoiceNotesSheetContent
import com.smruthijournal.records.RecordsScreen
import com.smruthijournal.records.RecordsViewModel
import com.smruthijournal.reminders.CalendarIntentHelper
import com.smruthijournal.reminders.ReminderScheduler
import com.smruthijournal.search.SearchEntityType
import com.smruthijournal.search.SearchViewModel
import com.smruthijournal.search.UniversalSearchSheetContent
import com.smruthijournal.settings.AppSettingsState
import com.smruthijournal.settings.SettingsViewModel
import com.smruthijournal.settings.SystemInfoState
import com.smruthijournal.tasks.TaskItem
import com.smruthijournal.tasks.TasksScreen
import com.smruthijournal.tasks.TasksViewModel
import com.smruthijournal.tasks.currentIsoDate
import com.smruthijournal.ui.components.SmruthiCard
import com.smruthijournal.ui.theme.LocalSmruthiColors

internal enum class SmruthiDestination(val label: String, val icon: Int, val inBottomBar: Boolean = true) {
    Journal("Journal", R.drawable.ic_book),
    Records("Records", R.drawable.ic_layers),
    Books("Books", R.drawable.ic_library),
    Tasks("Tasks", R.drawable.ic_tasks),
    Habits("Habits", R.drawable.ic_habits),
    Settings("Settings", R.drawable.ic_settings, inBottomBar = false),
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun SmruthiAppShell(
    journalViewModel: JournalViewModel,
    recordsViewModel: RecordsViewModel,
    booksViewModel: BooksViewModel,
    searchViewModel: SearchViewModel,
    tasksViewModel: TasksViewModel,
    habitsViewModel: HabitsViewModel,
    settingsViewModel: SettingsViewModel,
    mediaViewModel: MediaViewModel,
    syncState: SyncUiState = SyncUiState(),
    onSyncNow: () -> Unit = {},
    authEnforced: Boolean = false,
    onSignOut: () -> Unit = {},
) {
    var selected by rememberSaveable { mutableStateOf(SmruthiDestination.Journal) }
    val journalState by journalViewModel.state.collectAsStateWithLifecycle()
    val citySearch by journalViewModel.citySearch.collectAsStateWithLifecycle()
    val recordsState by recordsViewModel.state.collectAsStateWithLifecycle()
    val booksState by booksViewModel.state.collectAsStateWithLifecycle()
    val searchState by searchViewModel.state.collectAsStateWithLifecycle()
    val tasksState by tasksViewModel.state.collectAsStateWithLifecycle()
    val habitsState by habitsViewModel.state.collectAsStateWithLifecycle()
    val settingsState by settingsViewModel.state.collectAsStateWithLifecycle()
    val systemInfo by settingsViewModel.systemInfo.collectAsStateWithLifecycle()
    val mediaState by mediaViewModel.state.collectAsStateWithLifecycle()
    val context = LocalContext.current

    LaunchedEffect(tasksState.tasks, settingsState) {
        ReminderScheduler.reconcile(context, tasksState.tasks, settingsState)
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        contentWindowInsets = WindowInsets(0, 0, 0, 0),
        bottomBar = {
            FloatingPillBottomBar(
                selected = selected,
                onDestination = { selected = it },
                onOpenUniversalSearch = { searchViewModel.setVisible(true) },
            )
        },
    ) { padding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(MaterialTheme.colorScheme.background)
                .padding(padding)
                .consumeWindowInsets(padding),
        ) {
            when (selected) {
                SmruthiDestination.Journal -> JournalScreen(
                    state = journalState,
                    onSelectTab = journalViewModel::selectTab,
                    onSelectBook = journalViewModel::selectBook,
                    onShowBookSwitcher = journalViewModel::setBookSwitcherVisible,
                    onToggleSearch = journalViewModel::toggleSearch,
                    onSearchQuery = journalViewModel::updateSearchQuery,
                    onSelectMediaFilter = journalViewModel::selectMediaFilter,
                    onSelectCalendarDate = journalViewModel::selectCalendarDate,
                    onSelectCluster = journalViewModel::selectCluster,
                    onOpenEntry = journalViewModel::openEntry,
                    onShowComposer = journalViewModel::setComposerVisible,
                    onCreateEntry = journalViewModel::createEntry,
                    onLocationPermission = journalViewModel::onLocationPermission,
                    onSkipLocation = journalViewModel::skipLocation,
                    onUpdateEntry = journalViewModel::updateEntry,
                    citySearch = citySearch,
                    onSearchCities = journalViewModel::searchCities,
                    onDeleteEntry = journalViewModel::deleteEntry,
                    onRestoreEntry = journalViewModel::restoreEntry,
                    onCreateTaskFromEntry = { entry ->
                        tasksViewModel.createTaskFromJournalEntry(
                            entryId = entry.id,
                            title = entry.title,
                            defaultPriority = settingsState.defaultTaskPriority,
                        )
                        selected = SmruthiDestination.Tasks
                    },
                    mediaState = mediaState,
                    calendarPhotos = journalState.calendarPhotos(mediaState),
                    onLoadCalendarAttachments = mediaViewModel::loadJournalAttachments,
                    onLoadCalendarPreview = mediaViewModel::loadPreviewIfNeeded,
                    onOpenVoiceNotes = { mediaViewModel.setVoiceSheetVisible(true) },
                    onLoadEntryAttachments = { entryId ->
                        mediaViewModel.loadAttachments("journal_entry", entryId)
                    },
                    onUploadEntryPhoto = { entryId, filename, contentType, bytes ->
                        mediaViewModel.uploadPhoto(
                            entityType = "journal_entry",
                            entityId = entryId,
                            filename = filename,
                            contentType = contentType,
                            bytes = bytes,
                        )
                    },
                    onDeleteAttachment = mediaViewModel::deleteAttachment,
                    onOpenSettings = { selected = SmruthiDestination.Settings },
                )
                SmruthiDestination.Records -> RecordsScreen(
                    state = recordsState,
                    onSelectType = recordsViewModel::selectType,
                    onToggleExpiringOnly = recordsViewModel::selectExpiringOnly,
                    onToggleSearch = recordsViewModel::toggleSearch,
                    onSearchQuery = recordsViewModel::updateSearchQuery,
                    onOpenRecord = recordsViewModel::openRecord,
                    onShowComposer = recordsViewModel::setComposerVisible,
                    onCreateRecord = recordsViewModel::createRecord,
                    onUpdateRecord = recordsViewModel::updateRecord,
                    onDeleteRecord = recordsViewModel::deleteRecord,
                    onCreateReminderTask = { rec ->
                        tasksViewModel.createTask(
                            title = rec.title + (rec.expiryOrNextDate?.let { " ($it)" } ?: ""),
                            description = rec.locationOrStorage.takeIf { it.isNotBlank() }?.let { "Location: $it" } ?: "",
                            dueDate = rec.expiryOrNextDate ?: currentIsoDate(),
                            priority = settingsState.defaultTaskPriority,
                            projectId = null,
                        )
                        selected = SmruthiDestination.Tasks
                    },
                    onAddToCalendar = { rec ->
                        CalendarIntentHelper.launchAddToCalendar(
                            context,
                            TaskItem(
                                id = rec.id,
                                title = rec.title,
                                description = rec.notes.ifBlank { rec.locationOrStorage },
                                dueDate = rec.expiryOrNextDate ?: rec.primaryDate,
                            ),
                        )
                    },
                    mediaState = mediaState,
                    onLoadRecordAttachments = { recId ->
                        mediaViewModel.loadAttachments("record", recId)
                    },
                    onUploadRecordPhoto = { recId, filename, contentType, bytes ->
                        mediaViewModel.uploadPhoto(
                            entityType = "record",
                            entityId = recId,
                            filename = filename,
                            contentType = contentType,
                            bytes = bytes,
                        )
                    },
                    onDeleteAttachment = mediaViewModel::deleteAttachment,
                    onOpenSettings = { selected = SmruthiDestination.Settings },
                )
                SmruthiDestination.Books -> BooksScreen(
                    state = booksState,
                    onSelectStatus = booksViewModel::selectStatus,
                    onToggleLentOnly = booksViewModel::toggleLentOnly,
                    onToggleSearch = booksViewModel::toggleSearch,
                    onSearchQuery = booksViewModel::updateSearchQuery,
                    onOpenBook = booksViewModel::openBook,
                    onShowComposer = booksViewModel::setComposerVisible,
                    onCreateBook = booksViewModel::createBook,
                    onUpdateBook = booksViewModel::updateBook,
                    onUpdateProgress = booksViewModel::updateProgress,
                    onMarkFinished = booksViewModel::markFinished,
                    onDeleteBook = booksViewModel::deleteBook,
                    onAddNote = booksViewModel::addNote,
                    onDeleteNote = booksViewModel::deleteNote,
                    onCreateReadingTask = { book ->
                        tasksViewModel.createTask(
                            title = "Read: ${book.title}",
                            description = book.author.takeIf { it.isNotBlank() }?.let { "Author: $it" } ?: "",
                            dueDate = currentIsoDate(),
                            priority = settingsState.defaultTaskPriority,
                            projectId = null,
                        )
                        selected = SmruthiDestination.Tasks
                    },
                    mediaState = mediaState,
                    onLoadBookAttachments = { bookId ->
                        mediaViewModel.loadAttachments("book", bookId)
                    },
                    onUploadBookPhoto = { bookId, filename, contentType, bytes ->
                        mediaViewModel.uploadPhoto(
                            entityType = "book",
                            entityId = bookId,
                            filename = filename,
                            contentType = contentType,
                            bytes = bytes,
                        )
                    },
                    onDeleteAttachment = mediaViewModel::deleteAttachment,
                    onOpenSettings = { selected = SmruthiDestination.Settings },
                )
                SmruthiDestination.Tasks -> TasksScreen(
                    state = tasksState,
                    defaultPriority = settingsState.defaultTaskPriority,
                    onSelectView = tasksViewModel::selectView,
                    onSelectProject = tasksViewModel::selectProject,
                    onToggleGroupByProject = tasksViewModel::toggleGroupByProject,
                    onOpenTask = tasksViewModel::openTask,
                    onShowComposer = tasksViewModel::setComposerVisible,
                    onShowProjectDialog = tasksViewModel::setProjectDialogVisible,
                    onCreateProject = tasksViewModel::createProject,
                    onCreateProjectOutline = { name, status, desc, drafts ->
                        tasksViewModel.createProjectOutline(
                            name = name,
                            status = status,
                            description = desc,
                            tasks = drafts,
                            defaultPriority = settingsState.defaultTaskPriority,
                        )
                    },
                    onCreateTask = { title, desc, due, remTime, prio, projId, rec, subs ->
                        tasksViewModel.createTask(
                            title = title,
                            description = desc,
                            dueDate = due,
                            reminderTime = remTime,
                            priority = prio,
                            projectId = projId,
                            recurrence = rec,
                            subtasks = subs,
                        )
                    },
                    onUpdateTaskReminder = tasksViewModel::updateTaskReminder,
                    onAddToCalendar = { task ->
                        CalendarIntentHelper.launchAddToCalendar(context, task)
                    },
                    onToggleTask = tasksViewModel::toggleTask,
                    onDeleteTask = tasksViewModel::deleteTask,
                    onAddSubtask = tasksViewModel::addSubtask,
                    onToggleSubtask = tasksViewModel::toggleSubtask,
                    onDeleteSubtask = tasksViewModel::deleteSubtask,
                    onOpenSourceNote = { entryId ->
                        selected = SmruthiDestination.Journal
                        journalViewModel.openEntry(entryId)
                    },
                    mediaState = mediaState,
                    onLoadTaskAttachments = { taskId ->
                        mediaViewModel.loadAttachments("task", taskId)
                    },
                    onUploadTaskPhoto = { taskId, filename, contentType, bytes ->
                        mediaViewModel.uploadPhoto(
                            entityType = "task",
                            entityId = taskId,
                            filename = filename,
                            contentType = contentType,
                            bytes = bytes,
                        )
                    },
                    onDeleteAttachment = mediaViewModel::deleteAttachment,
                )
                SmruthiDestination.Habits -> HabitsScreen(
                    state = habitsState,
                    onShowComposer = habitsViewModel::setComposerVisible,
                    onCreateHabit = habitsViewModel::createHabit,
                    onToggleToday = habitsViewModel::toggleToday,
                    onToggleDay = habitsViewModel::toggleDay,
                )
                SmruthiDestination.Settings -> SettingsScreen(
                    syncState = syncState,
                    systemInfo = systemInfo,
                    journalBooks = journalState.books,
                    pendingUploads = mediaState.pendingCount,
                    authEnforced = authEnforced,
                    onSignOut = onSignOut,
                    appSettings = settingsState,
                    onSyncNow = onSyncNow,
                    onDefaultTabChange = settingsViewModel::setDefaultTab,
                    onThemeChange = settingsViewModel::setTheme,
                    onDefaultRegionChange = settingsViewModel::setDefaultRegion,
                    onDefaultJournalBookChange = settingsViewModel::setDefaultJournalBook,
                    onDefaultTaskViewChange = settingsViewModel::setDefaultTaskView,
                    onDefaultTaskPriorityChange = settingsViewModel::setDefaultTaskPriority,
                    onShowCompletedTasksChange = settingsViewModel::setShowCompletedTasks,
                    onTaskRemindersEnabledChange = settingsViewModel::setTaskRemindersEnabled,
                    onDefaultTaskReminderTimeChange = settingsViewModel::setDefaultTaskReminderTime,
                    onHabitReminderEnabledChange = settingsViewModel::setHabitReminderEnabled,
                    onHabitReminderTimeChange = settingsViewModel::setHabitReminderTime,
                    onResetDefaults = settingsViewModel::resetToDefaults,
                )
            }
            if (!syncState.connected || syncState.totalPendingCount > 0 || syncState.authRequired) {
                Surface(
                    modifier = Modifier
                        .align(Alignment.BottomCenter)
                        .padding(horizontal = 16.dp, vertical = 6.dp)
                        .clickable(onClick = onSyncNow),
                    shape = RoundedCornerShape(999.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.95f),
                    shadowElevation = 4.dp,
                ) {
                    Text(
                        text = when {
                            syncState.isSyncing -> "Syncing ${syncState.totalPendingCount} change(s)…"
                            syncState.authRequired -> "Sign in required · ${syncState.totalPendingCount} queued"
                            syncState.totalPendingCount > 0 -> "Offline · ${syncState.totalPendingCount} queued · Tap to sync"
                            else -> "Offline · using local cache · Tap to retry"
                        },
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                    )
                }
            }
        }
    }

    if (mediaState.showVoiceSheet) {
        ModalBottomSheet(
            onDismissRequest = { mediaViewModel.setVoiceSheetVisible(false) },
            sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
            containerColor = MaterialTheme.colorScheme.surface,
        ) {
            VoiceNotesSheetContent(
                state = mediaState,
                onRecordingFinished = mediaViewModel::uploadVoiceRecording,
                onRefresh = mediaViewModel::refreshAll,
                onSaveTranscript = mediaViewModel::updateTranscript,
                onRetryTranscription = mediaViewModel::retryTranscription,
                onPromoteToJournal = { id ->
                    mediaViewModel.promoteToJournal(id) { journalViewModel.refreshFromBackend() }
                },
                onPromoteToTask = { id ->
                    mediaViewModel.promoteToTask(id) { tasksViewModel.refresh() }
                },
            )
        }
    }
    if (searchState.isVisible) {
        ModalBottomSheet(
            onDismissRequest = { searchViewModel.setVisible(false) },
            sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
            containerColor = MaterialTheme.colorScheme.surface,
        ) {
            UniversalSearchSheetContent(
                state = searchState,
                onQueryChange = searchViewModel::updateQuery,
                onSelectType = searchViewModel::selectType,
                onSelectHit = { hit ->
                    searchViewModel.setVisible(false)
                    when (hit.entityType) {
                        SearchEntityType.JOURNAL -> {
                            selected = SmruthiDestination.Journal
                            journalViewModel.openEntry(hit.id)
                        }
                        SearchEntityType.RECORD -> {
                            selected = SmruthiDestination.Records
                            recordsViewModel.openRecord(hit.id)
                        }
                        SearchEntityType.BOOK -> {
                            selected = SmruthiDestination.Books
                            booksViewModel.openBook(hit.id)
                        }
                        SearchEntityType.BOOK_NOTE -> {
                            selected = SmruthiDestination.Books
                            booksViewModel.openBook(hit.parentId ?: hit.id)
                        }
                        SearchEntityType.TASK -> {
                            selected = SmruthiDestination.Tasks
                            tasksViewModel.openTask(hit.id)
                        }
                        SearchEntityType.HABIT -> {
                            selected = SmruthiDestination.Habits
                        }
                    }
                },
            )
        }
    }
}

/** Floating indigo pill bar matching nidhi-wealth's OwnerNavigation bar, plus 1-tap Universal Search. */
@Composable
private fun FloatingPillBottomBar(
    selected: SmruthiDestination,
    onDestination: (SmruthiDestination) -> Unit,
    onOpenUniversalSearch: () -> Unit,
) {
    val colors = LocalSmruthiColors.current
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .navigationBarsPadding()
            .padding(horizontal = 14.dp, vertical = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Surface(
            modifier = Modifier.weight(1f),
            shape = RoundedCornerShape(26.dp),
            color = colors.navBarContainer,
            shadowElevation = 8.dp,
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 8.dp, vertical = 8.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                SmruthiDestination.entries.filter { it.inBottomBar }.forEach { destination ->
                    val isSelected = destination == selected
                    val pillShape = RoundedCornerShape(18.dp)
                    Row(
                        modifier = Modifier
                            .clip(pillShape)
                            .background(if (isSelected) colors.navPillSelected else Color.Transparent)
                            .clickable(role = Role.Tab) { onDestination(destination) }
                            .semantics {
                                this.selected = isSelected
                                contentDescription = destination.label
                            }
                            .padding(
                                horizontal = if (isSelected) 12.dp else 10.dp,
                                vertical = 10.dp,
                            ),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Icon(
                            painter = painterResource(destination.icon),
                            contentDescription = null,
                            tint = if (isSelected) colors.navPillSelectedContent else Color.White.copy(alpha = 0.82f),
                            modifier = Modifier.size(20.dp),
                        )
                        if (isSelected) {
                            Text(
                                text = destination.label,
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = FontWeight.Bold,
                                color = colors.navPillSelectedContent,
                            )
                        }
                    }
                }
            }
        }
        Surface(
            modifier = Modifier
                .size(50.dp)
                .clip(CircleShape)
                .clickable(onClick = onOpenUniversalSearch)
                .semantics { contentDescription = "Universal Search" },
            shape = CircleShape,
            color = colors.navBarContainer,
            shadowElevation = 8.dp,
        ) {
            Box(contentAlignment = Alignment.Center) {
                Icon(
                    painter = painterResource(R.drawable.ic_search),
                    contentDescription = "Universal Search",
                    tint = Color.White,
                    modifier = Modifier.size(22.dp),
                )
            }
        }
    }
}

@Composable
private fun SettingsScreen(
    syncState: SyncUiState,
    systemInfo: SystemInfoState?,
    journalBooks: List<JournalBook>,
    pendingUploads: Int,
    authEnforced: Boolean,
    onSignOut: () -> Unit,
    appSettings: AppSettingsState,
    onSyncNow: () -> Unit,
    onDefaultTabChange: (String) -> Unit,
    onThemeChange: (String) -> Unit,
    onDefaultRegionChange: (String) -> Unit,
    onDefaultJournalBookChange: (String) -> Unit,
    onDefaultTaskViewChange: (String) -> Unit,
    onDefaultTaskPriorityChange: (Int) -> Unit,
    onShowCompletedTasksChange: (Boolean) -> Unit,
    onTaskRemindersEnabledChange: (Boolean) -> Unit,
    onDefaultTaskReminderTimeChange: (String) -> Unit,
    onHabitReminderEnabledChange: (Boolean) -> Unit,
    onHabitReminderTimeChange: (String) -> Unit,
    onResetDefaults: () -> Unit,
) {
    val colors = LocalSmruthiColors.current
    val context = LocalContext.current
    var notificationsGranted by remember {
        mutableStateOf(
            Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
                ContextCompat.checkSelfPermission(
                    context,
                    Manifest.permission.POST_NOTIFICATIONS,
                ) == PackageManager.PERMISSION_GRANTED,
        )
    }
    val notificationPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission(),
    ) { granted ->
        notificationsGranted = granted
    }
    Column(
        modifier = Modifier
            .fillMaxSize()
            .statusBarsPadding()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 18.dp, vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(
                text = "Owner Settings",
                style = MaterialTheme.typography.headlineMedium,
                color = MaterialTheme.colorScheme.onBackground,
            )
            Text(
                text = "ಸ್ಮೃತಿ (Smruthi) · Companion to ನಿಧಿ (Nidhi)",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }

        // Backend connectivity card
        SmruthiCard {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = "FastAPI Backend",
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onSurface,
                )
                Surface(
                    shape = RoundedCornerShape(999.dp),
                    color = if (syncState.connected) colors.positiveSoft else MaterialTheme.colorScheme.surfaceVariant,
                ) {
                    Text(
                        text = when {
                            syncState.isSyncing -> "Syncing…"
                            syncState.connected -> "Connected"
                            else -> "Offline"
                        },
                        style = MaterialTheme.typography.labelSmall,
                        color = if (syncState.connected) colors.positive else MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                    )
                }
            }
            if (syncState.baseUrl.isNotBlank()) {
                Text(
                    text = "Endpoint: ${syncState.baseUrl}",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            Text(
                text = syncState.message,
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            val totalMedia = maxOf(pendingUploads, syncState.pendingMediaCount)
            if (syncState.pendingOpsCount > 0 || totalMedia > 0) {
                Text(
                    text = "Pending sync: ${syncState.pendingOpsCount} data edit(s), $totalMedia media capture(s)",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.primary,
                )
            }
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Button(
                    onClick = onSyncNow,
                    shape = RoundedCornerShape(12.dp),
                ) {
                    Text("Check Health & Sync", style = MaterialTheme.typography.labelLarge)
                }
                if (authEnforced) {
                    OutlinedButton(
                        onClick = onSignOut,
                        shape = RoundedCornerShape(12.dp),
                    ) {
                        Text("Sign Out", style = MaterialTheme.typography.labelLarge)
                    }
                }
            }
        }

        // UI-Configurable App Settings (persisted via /api/settings)
        SmruthiCard {
            Text(
                text = "App Preferences",
                style = MaterialTheme.typography.titleMedium,
                color = MaterialTheme.colorScheme.primary,
            )
            Text(
                text = "Synced via /api/settings across clients.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )

            Text("Default Landing Tab", style = MaterialTheme.typography.labelMedium)
            Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                listOf(
                    "journal" to "Journal",
                    "records" to "Records",
                    "books" to "Books",
                    "tasks" to "Tasks",
                    "habits" to "Habits",
                ).forEach { (key, label) ->
                    FilterChip(
                        selected = appSettings.defaultTab == key,
                        onClick = { onDefaultTabChange(key) },
                        label = { Text(label) },
                    )
                }
            }

            Text("Theme", style = MaterialTheme.typography.labelMedium)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("system" to "System", "light" to "Light", "dark" to "Dark").forEach { (key, label) ->
                    FilterChip(
                        selected = appSettings.theme == key,
                        onClick = { onThemeChange(key) },
                        label = { Text(label) },
                    )
                }
            }

            Text("Default Journal Book", style = MaterialTheme.typography.labelMedium)
            val bookOptions = if (journalBooks.isNotEmpty()) {
                journalBooks.map { it.id to it.name }
            } else {
                listOf("daily" to "Daily Journal", "ideas" to "Ideas & Notes")
            }
            Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                bookOptions.forEach { (key, label) ->
                    FilterChip(
                        selected = appSettings.defaultJournalBook == key,
                        onClick = { onDefaultJournalBookChange(key) },
                        label = { Text(label) },
                    )
                }
            }

            Text("Default Region", style = MaterialTheme.typography.labelMedium)
            var regionDraft by remember(appSettings.defaultRegion) { mutableStateOf(appSettings.defaultRegion) }
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                OutlinedTextField(
                    value = regionDraft,
                    onValueChange = { regionDraft = it },
                    singleLine = true,
                    modifier = Modifier.weight(1f),
                    placeholder = { Text("Karnataka") },
                )
                OutlinedButton(
                    onClick = { onDefaultRegionChange(regionDraft) },
                    enabled = regionDraft.trim().isNotEmpty() && regionDraft.trim() != appSettings.defaultRegion,
                    shape = RoundedCornerShape(12.dp),
                ) {
                    Text("Save", style = MaterialTheme.typography.labelMedium)
                }
            }

            Text("Default Tasks View", style = MaterialTheme.typography.labelMedium)
            Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                listOf(
                    "all" to "All",
                    "today" to "Today",
                    "upcoming" to "Upcoming",
                    "someday" to "Someday",
                ).forEach { (key, label) ->
                    FilterChip(
                        selected = appSettings.defaultTaskView == key,
                        onClick = { onDefaultTaskViewChange(key) },
                        label = { Text(label) },
                    )
                }
            }

            Text("Default New Task Priority", style = MaterialTheme.typography.labelMedium)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                (1..4).forEach { p ->
                    FilterChip(
                        selected = appSettings.defaultTaskPriority == p,
                        onClick = { onDefaultTaskPriorityChange(p) },
                        label = { Text("P$p") },
                    )
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = "Show completed tasks",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurface,
                )
                Switch(
                    checked = appSettings.showCompletedTasks,
                    onCheckedChange = onShowCompletedTasksChange,
                )
            }

            OutlinedButton(
                onClick = onResetDefaults,
                shape = RoundedCornerShape(12.dp),
            ) {
                Text("Reset Preferences to Defaults", style = MaterialTheme.typography.labelMedium)
            }
        }

        // Notifications & Reminders card
        SmruthiCard {
            Text(
                text = "Notifications & Reminders",
                style = MaterialTheme.typography.titleMedium,
                color = MaterialTheme.colorScheme.primary,
            )
            Text(
                text = "Reminder preferences sync from FastAPI and schedule local notifications on this device.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !notificationsGranted) {
                Button(
                    onClick = {
                        notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                    },
                    shape = RoundedCornerShape(12.dp),
                ) {
                    Text("Allow Android Notifications", style = MaterialTheme.typography.labelLarge)
                }
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = "Task reminders",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurface,
                )
                Switch(
                    checked = appSettings.taskRemindersEnabled,
                    onCheckedChange = onTaskRemindersEnabledChange,
                )
            }
            if (appSettings.taskRemindersEnabled) {
                Text("Default Task Reminder Time", style = MaterialTheme.typography.labelMedium)
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    listOf("08:00", "09:00", "10:00", "13:00", "18:00").forEach { slot ->
                        FilterChip(
                            selected = appSettings.defaultTaskReminderTime == slot,
                            onClick = { onDefaultTaskReminderTimeChange(slot) },
                            label = { Text(slot) },
                        )
                    }
                }
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = "Daily habit check-in reminder",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurface,
                )
                Switch(
                    checked = appSettings.habitReminderEnabled,
                    onCheckedChange = onHabitReminderEnabledChange,
                )
            }
            if (appSettings.habitReminderEnabled) {
                Text("Habit Reminder Time", style = MaterialTheme.typography.labelMedium)
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    listOf("08:00", "12:00", "18:00", "20:00", "21:30").forEach { slot ->
                        FilterChip(
                            selected = appSettings.habitReminderTime == slot,
                            onClick = { onHabitReminderTimeChange(slot) },
                            label = { Text(slot) },
                        )
                    }
                }
            }
        }

        // Read-Only Server & Runtime Status card
        SmruthiCard {
            Text(
                text = "Server & Runtime Status",
                style = MaterialTheme.typography.titleMedium,
                color = MaterialTheme.colorScheme.primary,
            )
            Text(
                text = "Read-only diagnostics from server-side config.yaml.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            if (systemInfo != null) {
                Text(
                    text = "Owner Auth: ${if (systemInfo.authEnforced) "Enforced" else "Local dev"} · Session TTL: ${systemInfo.sessionHours}h",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurface,
                )
                Text(
                    text = "Transcription: ${systemInfo.transcriptionBackend} (${systemInfo.transcriptionModel})",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurface,
                )
                Text(
                    text = "Max Upload: ${systemInfo.maxUploadMb} MB · Age Backup: ${if (systemInfo.backupAgeConfigured) "Configured" else "Not set"}",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurface,
                )
                Text(
                    text = "Config Source: ${systemInfo.configSource}",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            } else {
                Text(
                    text = "Connect to FastAPI to inspect server runtime status.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}
