package com.smruthijournal.journal

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.smruthijournal.R
import com.smruthijournal.media.EntityPhotosSection
import com.smruthijournal.media.MediaUiState
import com.smruthijournal.media.UploadedAttachment
import com.smruthijournal.ui.components.SmruthiCard
import com.smruthijournal.ui.components.SmruthiFab
import com.smruthijournal.ui.components.SmruthiMediaArtwork
import com.smruthijournal.ui.theme.LocalSmruthiColors

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun JournalScreen(
    state: JournalUiState,
    onSelectTab: (JournalTab) -> Unit,
    onSelectBook: (String) -> Unit,
    onShowBookSwitcher: (Boolean) -> Unit,
    onToggleSearch: () -> Unit,
    onSearchQuery: (String) -> Unit,
    onSelectMediaFilter: (MediaFilter) -> Unit,
    onSelectCalendarDate: (JournalDate?) -> Unit,
    onSelectCluster: (String?) -> Unit,
    onOpenEntry: (String?) -> Unit,
    onShowComposer: (Boolean) -> Unit,
    onCreateEntry: (title: String, body: String, tags: String, location: String, includePhoto: Boolean) -> Unit,
    onUpdateEntry: (entryId: String, journalId: String, title: String, body: String, tags: String, location: String) -> Unit = { _, _, _, _, _, _ -> },
    onDeleteEntry: (entryId: String) -> Unit = {},
    onCreateTaskFromEntry: (JournalEntry) -> Unit = {},
    mediaState: MediaUiState = MediaUiState(),
    onOpenVoiceNotes: () -> Unit = {},
    onLoadEntryAttachments: (String) -> Unit = {},
    onUploadEntryPhoto: (entryId: String, filename: String, contentType: String, bytes: ByteArray) -> Unit = { _, _, _, _ -> },
    onDeleteAttachment: (UploadedAttachment) -> Unit = {},
    onOpenSettings: () -> Unit,
) {
    val colors = LocalSmruthiColors.current

    Box(modifier = Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        Column(modifier = Modifier.fillMaxSize()) {
            // Top bar matching reference screens + nidhi-wealth surface & indigo accent
            Surface(
                color = MaterialTheme.colorScheme.surface,
                shadowElevation = 1.dp,
            ) {
                Column(modifier = Modifier.fillMaxWidth().statusBarsPadding()) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 8.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        IconButton(onClick = { onShowBookSwitcher(true) }) {
                            Icon(
                                painter = painterResource(R.drawable.ic_menu),
                                contentDescription = "Switch journal",
                                tint = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(22.dp),
                            )
                        }
                        Text(
                            text = state.activeBook.name,
                            style = MaterialTheme.typography.titleLarge,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onSurface,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(8.dp))
                                .clickable { onShowBookSwitcher(true) }
                                .padding(horizontal = 4.dp, vertical = 6.dp),
                        )
                        IconButton(onClick = onOpenVoiceNotes) {
                            Icon(
                                painter = painterResource(R.drawable.ic_mic),
                                contentDescription = "Voice notes",
                                tint = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(21.dp),
                            )
                        }
                        IconButton(onClick = onToggleSearch) {
                            Icon(
                                painter = painterResource(if (state.isSearchActive) R.drawable.ic_close else R.drawable.ic_search),
                                contentDescription = "Search journal",
                                tint = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(21.dp),
                            )
                        }
                        Surface(
                            modifier = Modifier
                                .padding(end = 6.dp)
                                .size(34.dp)
                                .clip(CircleShape)
                                .clickable(onClick = onOpenSettings),
                            shape = CircleShape,
                            color = MaterialTheme.colorScheme.primaryContainer,
                            border = BorderStroke(1.dp, colors.subtleBorder),
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Text(
                                    text = "S",
                                    style = MaterialTheme.typography.labelLarge,
                                    fontWeight = FontWeight.Bold,
                                    color = MaterialTheme.colorScheme.primary,
                                )
                            }
                        }
                    }

                    if (state.isSearchActive) {
                        OutlinedTextField(
                            value = state.searchQuery,
                            onValueChange = onSearchQuery,
                            placeholder = { Text("Search notes, tags, places...") },
                            singleLine = true,
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 14.dp, vertical = 6.dp),
                        )
                    }

                    // Reference-style tab strip: [Book icon] List | Calendar | Media | Map
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        IconButton(
                            onClick = { onShowBookSwitcher(true) },
                            modifier = Modifier.size(38.dp),
                        ) {
                            Icon(
                                painter = painterResource(R.drawable.ic_book),
                                contentDescription = "Journals",
                                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.size(19.dp),
                            )
                        }
                        JournalTab.entries.forEach { tab ->
                            val selected = tab == state.selectedTab
                            Column(
                                modifier = Modifier
                                    .weight(1f)
                                    .clickable { onSelectTab(tab) }
                                    .padding(top = 8.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                            ) {
                                Text(
                                    text = tab.label,
                                    style = MaterialTheme.typography.labelLarge,
                                    fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                                    color = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                                Spacer(Modifier.height(8.dp))
                                Box(
                                    modifier = Modifier
                                        .fillMaxWidth(0.72f)
                                        .height(2.5.dp)
                                        .clip(RoundedCornerShape(2.dp))
                                        .background(if (selected) MaterialTheme.colorScheme.primary else Color.Transparent),
                                )
                            }
                        }
                    }
                    HorizontalDivider(color = colors.subtleBorder)
                }
            }

            // Active tab body
            Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
                when (state.selectedTab) {
                    JournalTab.LIST -> JournalListTab(
                        entriesByMonth = state.entriesByMonth,
                        onEntryClick = { onOpenEntry(it.id) },
                    )
                    JournalTab.CALENDAR -> JournalCalendarTab(
                        entries = state.filteredEntries,
                        selectedDate = state.selectedCalendarDate,
                        onSelectDate = onSelectCalendarDate,
                        onEntryClick = { onOpenEntry(it.id) },
                    )
                    JournalTab.MEDIA -> JournalMediaTab(
                        selectedFilter = state.selectedMediaFilter,
                        onSelectFilter = onSelectMediaFilter,
                        mediaItems = state.filteredMedia,
                        onItemClick = { onOpenEntry(it.id) },
                    )
                    JournalTab.MAP -> JournalMapTab(
                        clusters = state.mapClusters,
                        totalMappedEntries = state.filteredEntries.count { it.location != null },
                        selectedCluster = state.selectedCluster,
                        onSelectCluster = onSelectCluster,
                        onEntryClick = { onOpenEntry(it.id) },
                    )
                }
            }
        }

        // Floating '+' button positioned above the floating pill bottom bar
        SmruthiFab(
            onClick = { onShowComposer(true) },
            modifier = Modifier
                .align(Alignment.BottomEnd)
                .padding(end = 20.dp, bottom = 20.dp),
        )
    }

    // Journal Book Switcher Sheet
    if (state.showBookSwitcher) {
        ModalBottomSheet(
            onDismissRequest = { onShowBookSwitcher(false) },
            sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
            containerColor = MaterialTheme.colorScheme.surface,
        ) {
            Column(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Text(
                    text = "Journals",
                    style = MaterialTheme.typography.titleLarge,
                    color = MaterialTheme.colorScheme.onSurface,
                )
                state.books.forEach { book ->
                    val selected = book.id == state.selectedBookId
                    SmruthiCard(
                        onClick = { onSelectBook(book.id) },
                        contentPadding = PaddingValues(14.dp),
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = book.name,
                                    style = MaterialTheme.typography.titleMedium,
                                    color = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface,
                                )
                                Text(
                                    text = book.subtitle,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                            if (selected) {
                                Surface(
                                    shape = RoundedCornerShape(999.dp),
                                    color = MaterialTheme.colorScheme.primaryContainer,
                                ) {
                                    Text(
                                        text = "Active",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.primary,
                                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                                    )
                                }
                            }
                        }
                    }
                }
                Spacer(Modifier.height(16.dp))
            }
        }
    }

    // Entry Detail Sheet
    state.activeEntry?.let { entry ->
        ModalBottomSheet(
            onDismissRequest = { onOpenEntry(null) },
            sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
            containerColor = MaterialTheme.colorScheme.surface,
        ) {
            EntryDetailContent(
                entry = entry,
                books = state.books.filter { it.id != "all" },
                attachments = mediaState.attachmentsFor("journal_entry", entry.id),
                previews = mediaState.previewsByAttachmentId,
                onLoadAttachments = { onLoadEntryAttachments(entry.id) },
                onUploadPhoto = { filename, contentType, bytes ->
                    onUploadEntryPhoto(entry.id, filename, contentType, bytes)
                },
                onDeleteAttachment = onDeleteAttachment,
                onSaveEdit = { journalId, title, body, tags, location ->
                    onUpdateEntry(entry.id, journalId, title, body, tags, location)
                },
                onDeleteEntry = {
                    onDeleteEntry(entry.id)
                },
                onCreateTaskFromEntry = {
                    onOpenEntry(null)
                    onCreateTaskFromEntry(entry)
                },
            )
        }
    }

    // New Entry Composer Sheet
    if (state.showComposer) {
        ModalBottomSheet(
            onDismissRequest = { onShowComposer(false) },
            sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
            containerColor = MaterialTheme.colorScheme.surface,
        ) {
            NewEntrySheetContent(
                activeBookName = state.activeBook.name,
                onSave = onCreateEntry,
            )
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun EntryDetailContent(
    entry: JournalEntry,
    books: List<JournalBook>,
    attachments: List<UploadedAttachment>,
    previews: Map<String, androidx.compose.ui.graphics.ImageBitmap>,
    onLoadAttachments: () -> Unit,
    onUploadPhoto: (filename: String, contentType: String, bytes: ByteArray) -> Unit,
    onDeleteAttachment: (UploadedAttachment) -> Unit,
    onSaveEdit: (journalId: String, title: String, body: String, tags: String, location: String) -> Unit,
    onDeleteEntry: () -> Unit,
    onCreateTaskFromEntry: () -> Unit,
) {
    var isEditing by remember(entry.id) { mutableStateOf(false) }
    var showDeleteConfirm by remember(entry.id) { mutableStateOf(false) }
    var editBookId by remember(entry.id, entry.journalId) { mutableStateOf(entry.journalId) }
    var editTitle by remember(entry.id, entry.title) { mutableStateOf(entry.title) }
    var editBody by remember(entry.id, entry.body) { mutableStateOf(entry.body) }
    var editTags by remember(entry.id, entry.tags) { mutableStateOf(entry.tags.joinToString(", ")) }
    var editLocation by remember(entry.id, entry.location) { mutableStateOf(entry.location?.placeName.orEmpty()) }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .verticalScroll(rememberScrollState())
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
                text = "${entry.date.dayOfWeekShort()}, ${entry.date.dayPadded()} ${entry.date.monthYearLabel()} · ${entry.timeLabel}",
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.primary,
                modifier = Modifier.weight(1f),
            )
            if (!isEditing) {
                TextButton(
                    onClick = { showDeleteConfirm = true },
                    colors = ButtonDefaults.textButtonColors(
                        contentColor = MaterialTheme.colorScheme.error,
                    ),
                ) {
                    Text("Delete")
                }
            }
            TextButton(
                onClick = {
                    if (isEditing) {
                        editBookId = entry.journalId
                        editTitle = entry.title
                        editBody = entry.body
                        editTags = entry.tags.joinToString(", ")
                        editLocation = entry.location?.placeName.orEmpty()
                        isEditing = false
                    } else {
                        isEditing = true
                    }
                },
            ) {
                Text(if (isEditing) "Cancel" else "Edit")
            }
        }

        if (isEditing) {
            if (books.size > 1) {
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    books.forEach { book ->
                        FilterChip(
                            selected = editBookId == book.id,
                            onClick = { editBookId = book.id },
                            label = { Text(book.name) },
                        )
                    }
                }
            }
            OutlinedTextField(
                value = editTitle,
                onValueChange = { editTitle = it },
                label = { Text("Title") },
                singleLine = true,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth(),
            )
            OutlinedTextField(
                value = editBody,
                onValueChange = { editBody = it },
                label = { Text("Write your thoughts...") },
                minLines = 3,
                maxLines = 6,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth(),
            )
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                OutlinedTextField(
                    value = editTags,
                    onValueChange = { editTags = it },
                    label = { Text("Tags (comma)") },
                    singleLine = true,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.weight(1f),
                )
                OutlinedTextField(
                    value = editLocation,
                    onValueChange = { editLocation = it },
                    label = { Text("Location") },
                    singleLine = true,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.weight(1f),
                )
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                OutlinedButton(
                    onClick = {
                        editBookId = entry.journalId
                        editTitle = entry.title
                        editBody = entry.body
                        editTags = entry.tags.joinToString(", ")
                        editLocation = entry.location?.placeName.orEmpty()
                        isEditing = false
                    },
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.weight(1f).height(46.dp),
                ) {
                    Text("Cancel")
                }
                Button(
                    onClick = {
                        onSaveEdit(editBookId, editTitle, editBody, editTags, editLocation)
                        isEditing = false
                    },
                    enabled = editTitle.isNotBlank() || editBody.isNotBlank(),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.weight(1f).height(46.dp),
                ) {
                    Text("Save Changes", style = MaterialTheme.typography.labelLarge)
                }
            }
            return@Column
        }

        Text(
            text = entry.title,
            style = MaterialTheme.typography.headlineSmall,
            color = MaterialTheme.colorScheme.onSurface,
        )
        entry.primaryMedia?.let { media ->
            SmruthiMediaArtwork(
                style = media.artwork,
                mediaType = media.type,
                label = media.caption,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(180.dp)
                    .clip(RoundedCornerShape(16.dp)),
            )
        }
        Text(
            text = entry.body,
            style = MaterialTheme.typography.bodyLarge,
            color = MaterialTheme.colorScheme.onSurface,
        )
        entry.location?.let { loc ->
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Icon(
                    painter = painterResource(R.drawable.ic_pin),
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.secondary,
                    modifier = Modifier.size(16.dp),
                )
                Text(
                    text = "${loc.placeName}, ${loc.region}",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
        if (entry.tags.isNotEmpty()) {
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                entry.tags.forEach { tag ->
                    Surface(
                        shape = RoundedCornerShape(999.dp),
                        color = MaterialTheme.colorScheme.primaryContainer,
                    ) {
                        Text(
                            text = "#$tag",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onPrimaryContainer,
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                        )
                    }
                }
            }
        }
        Spacer(Modifier.height(4.dp))
        EntityPhotosSection(
            entityType = "journal_entry",
            entityId = entry.id,
            attachments = attachments,
            previews = previews,
            onLoadAttachments = onLoadAttachments,
            onUploadPhoto = onUploadPhoto,
            onDeleteAttachment = onDeleteAttachment,
        )
        Spacer(Modifier.height(4.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            OutlinedButton(
                onClick = { showDeleteConfirm = true },
                shape = RoundedCornerShape(14.dp),
                colors = ButtonDefaults.outlinedButtonColors(
                    contentColor = MaterialTheme.colorScheme.error,
                ),
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.error.copy(alpha = 0.5f)),
                modifier = Modifier.height(46.dp),
            ) {
                Text("Delete", style = MaterialTheme.typography.labelLarge)
            }
            Button(
                onClick = onCreateTaskFromEntry,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.weight(1f).height(46.dp),
            ) {
                Text("Create Task from Note", style = MaterialTheme.typography.labelLarge)
            }
        }
    }

    if (showDeleteConfirm) {
        AlertDialog(
            onDismissRequest = { showDeleteConfirm = false },
            title = { Text("Delete journal entry?") },
            text = { Text("Delete \"${entry.title.ifBlank { "Untitled" }}\"? This cannot be undone.") },
            confirmButton = {
                TextButton(
                    onClick = {
                        showDeleteConfirm = false
                        onDeleteEntry()
                    },
                    colors = ButtonDefaults.textButtonColors(
                        contentColor = MaterialTheme.colorScheme.error,
                    ),
                ) {
                    Text("Delete")
                }
            },
            dismissButton = {
                TextButton(onClick = { showDeleteConfirm = false }) {
                    Text("Cancel")
                }
            },
        )
    }
}

@Composable
private fun NewEntrySheetContent(
    activeBookName: String,
    onSave: (title: String, body: String, tags: String, location: String, includePhoto: Boolean) -> Unit,
) {
    var title by remember { mutableStateOf("") }
    var body by remember { mutableStateOf("") }
    var tags by remember { mutableStateOf("") }
    var location by remember { mutableStateOf("Indiranagar, Bengaluru") }
    var includePhoto by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 20.dp)
            .padding(bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text(
            text = "New Entry · $activeBookName",
            style = MaterialTheme.typography.titleLarge,
            color = MaterialTheme.colorScheme.onSurface,
        )
        OutlinedTextField(
            value = title,
            onValueChange = { title = it },
            label = { Text("Title") },
            singleLine = true,
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier.fillMaxWidth(),
        )
        OutlinedTextField(
            value = body,
            onValueChange = { body = it },
            label = { Text("Write your thoughts...") },
            minLines = 3,
            maxLines = 5,
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier.fillMaxWidth(),
        )
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            OutlinedTextField(
                value = tags,
                onValueChange = { tags = it },
                label = { Text("Tags (comma)") },
                singleLine = true,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.weight(1f),
            )
            OutlinedTextField(
                value = location,
                onValueChange = { location = it },
                label = { Text("Location") },
                singleLine = true,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.weight(1f),
            )
        }
        Row(
            verticalAlignment = Alignment.CenterVertically,
            modifier = Modifier.clickable { includePhoto = !includePhoto },
        ) {
            Checkbox(checked = includePhoto, onCheckedChange = { includePhoto = it })
            Spacer(Modifier.width(4.dp))
            Text(
                text = "Attach sample photo cover",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurface,
            )
        }
        Button(
            onClick = { onSave(title, body, tags, location, includePhoto) },
            enabled = title.isNotBlank() || body.isNotBlank(),
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier.fillMaxWidth().height(48.dp),
        ) {
            Text("Save Entry", style = MaterialTheme.typography.labelLarge)
        }
    }
}
