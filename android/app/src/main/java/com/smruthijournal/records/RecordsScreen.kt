package com.smruthijournal.records

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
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
import com.smruthijournal.ui.theme.LocalSmruthiColors

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun RecordsScreen(
    state: RecordsUiState,
    onSelectType: (RecordType?) -> Unit,
    onToggleExpiringOnly: () -> Unit,
    onToggleSearch: () -> Unit,
    onSearchQuery: (String) -> Unit,
    onOpenRecord: (String?) -> Unit,
    onShowComposer: (Boolean) -> Unit,
    onCreateRecord: (
        type: RecordType,
        title: String,
        subtitle: String,
        status: String,
        locationOrStorage: String,
        primaryDate: String?,
        expiryOrNextDate: String?,
        notes: String,
        tagsRaw: String,
    ) -> Unit,
    onUpdateRecord: (
        recordId: String,
        type: RecordType,
        title: String,
        subtitle: String,
        status: String,
        locationOrStorage: String,
        primaryDate: String?,
        expiryOrNextDate: String?,
        notes: String,
        tagsRaw: String,
    ) -> Unit,
    onDeleteRecord: (String) -> Unit,
    onCreateReminderTask: (RecordItem) -> Unit,
    onAddToCalendar: (RecordItem) -> Unit,
    mediaState: MediaUiState = MediaUiState(),
    onLoadRecordAttachments: (String) -> Unit = {},
    onUploadRecordPhoto: (recordId: String, filename: String, contentType: String, bytes: ByteArray) -> Unit = { _, _, _, _ -> },
    onDeleteAttachment: (UploadedAttachment) -> Unit = {},
    onOpenSettings: () -> Unit,
) {
    val colors = LocalSmruthiColors.current

    Box(modifier = Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        Column(modifier = Modifier.fillMaxSize()) {
            Surface(color = MaterialTheme.colorScheme.surface, shadowElevation = 1.dp) {
                Column(modifier = Modifier.fillMaxWidth().statusBarsPadding()) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "Records",
                                style = MaterialTheme.typography.titleLarge,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.onSurface,
                            )
                            Text(
                                text = "${state.filteredRecords.size} items in vault",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        IconButton(onClick = onToggleSearch) {
                            Icon(
                                painter = painterResource(if (state.isSearchActive) R.drawable.ic_close else R.drawable.ic_search),
                                contentDescription = "Search records",
                                tint = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(21.dp),
                            )
                        }
                        Surface(
                            modifier = Modifier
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
                            placeholder = { Text("Search items, docs, places, tags...") },
                            singleLine = true,
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 14.dp, vertical = 6.dp),
                        )
                    }

                    // Type filter strip
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState())
                            .padding(horizontal = 14.dp, vertical = 6.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        FilterChip(
                            selected = state.selectedType == null && !state.expiringOnly,
                            onClick = { onSelectType(null) },
                            label = { Text("All (${state.records.size})") },
                        )
                        RecordType.entries.forEach { type ->
                            val cnt = state.countFor(type)
                            FilterChip(
                                selected = state.selectedType == type,
                                onClick = { onSelectType(type) },
                                label = { Text(if (cnt > 0) "${type.label} ($cnt)" else type.label) },
                            )
                        }
                    }
                    HorizontalDivider(color = colors.subtleBorder)
                }
            }

            LazyColumn(
                modifier = Modifier.weight(1f).fillMaxWidth(),
                contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 92.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                if (state.expiringSoonRecords.isNotEmpty()) {
                    item(key = "expiring_banner") {
                        SmruthiCard(
                            onClick = onToggleExpiringOnly,
                            contentPadding = PaddingValues(14.dp),
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = "Expiring / Due Soon (${state.expiringSoonRecords.size})",
                                        style = MaterialTheme.typography.titleSmall,
                                        color = Color(0xFFD97706),
                                        fontWeight = FontWeight.Bold,
                                    )
                                    Text(
                                        text = if (state.expiringOnly) {
                                            "Showing items due within 30 days · Tap to show all"
                                        } else {
                                            "Warranties, docs, or services due within 30 days"
                                        },
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }
                            }
                        }
                    }
                }

                if (state.filteredRecords.isEmpty()) {
                    item(key = "empty_records") {
                        SmruthiCard {
                            Text(
                                text = "No records yet",
                                style = MaterialTheme.typography.titleMedium,
                                color = MaterialTheme.colorScheme.onSurface,
                            )
                            Text(
                                text = "Tap + to add an item, document, maintenance log, health note, person, place, or book.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                } else {
                    items(state.filteredRecords, key = { it.id }) { rec ->
                        RecordRowCard(record = rec, onClick = { onOpenRecord(rec.id) })
                    }
                }
            }
        }

        SmruthiFab(
            onClick = { onShowComposer(true) },
            modifier = Modifier
                .align(Alignment.BottomEnd)
                .padding(end = 20.dp, bottom = 20.dp),
        )
    }

    // Detail / Edit Sheet
    state.activeRecord?.let { rec ->
        ModalBottomSheet(
            onDismissRequest = { onOpenRecord(null) },
            sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
            containerColor = MaterialTheme.colorScheme.surface,
        ) {
            RecordDetailSheetContent(
                record = rec,
                attachments = mediaState.attachmentsFor("record", rec.id),
                previews = mediaState.previewsByAttachmentId,
                onLoadAttachments = { onLoadRecordAttachments(rec.id) },
                onUploadPhoto = { filename, contentType, bytes ->
                    onUploadRecordPhoto(rec.id, filename, contentType, bytes)
                },
                onDeleteAttachment = onDeleteAttachment,
                onSaveEdit = { type, title, subtitle, status, loc, pDate, eDate, notes, tags ->
                    onUpdateRecord(rec.id, type, title, subtitle, status, loc, pDate, eDate, notes, tags)
                },
                onCreateReminderTask = {
                    onOpenRecord(null)
                    onCreateReminderTask(rec)
                },
                onAddToCalendar = { onAddToCalendar(rec) },
                onDelete = { onDeleteRecord(rec.id) },
            )
        }
    }

    // New Record Sheet
    if (state.showComposer) {
        ModalBottomSheet(
            onDismissRequest = { onShowComposer(false) },
            sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
            containerColor = MaterialTheme.colorScheme.surface,
        ) {
            RecordFormContent(
                heading = "New Record",
                initialType = state.selectedType ?: RecordType.ITEM,
                initialRecord = null,
                onCancel = { onShowComposer(false) },
                onSave = onCreateRecord,
            )
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun RecordRowCard(
    record: RecordItem,
    onClick: () -> Unit,
) {
    SmruthiCard(onClick = onClick, contentPadding = PaddingValues(14.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Surface(
                shape = RoundedCornerShape(999.dp),
                color = MaterialTheme.colorScheme.primaryContainer,
            ) {
                Text(
                    text = record.recordType.singular,
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onPrimaryContainer,
                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                )
            }
            Text(
                text = record.status.replaceFirstChar { it.uppercase() },
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        Text(
            text = record.title,
            style = MaterialTheme.typography.titleMedium,
            color = MaterialTheme.colorScheme.onSurface,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
        )
        if (record.subtitle.isNotBlank()) {
            Text(
                text = record.subtitle,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            if (record.locationOrStorage.isNotBlank()) {
                Text(
                    text = record.locationOrStorage,
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.secondary,
                )
            }
            record.expiryOrNextDate?.let { exp ->
                Text(
                    text = "Due/Exp: $exp",
                    style = MaterialTheme.typography.labelSmall,
                    color = Color(0xFFD97706),
                    fontWeight = FontWeight.Medium,
                )
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun RecordDetailSheetContent(
    record: RecordItem,
    attachments: List<UploadedAttachment>,
    previews: Map<String, androidx.compose.ui.graphics.ImageBitmap>,
    onLoadAttachments: () -> Unit,
    onUploadPhoto: (filename: String, contentType: String, bytes: ByteArray) -> Unit,
    onDeleteAttachment: (UploadedAttachment) -> Unit,
    onSaveEdit: (
        type: RecordType,
        title: String,
        subtitle: String,
        status: String,
        locationOrStorage: String,
        primaryDate: String?,
        expiryOrNextDate: String?,
        notes: String,
        tagsRaw: String,
    ) -> Unit,
    onCreateReminderTask: () -> Unit,
    onAddToCalendar: () -> Unit,
    onDelete: () -> Unit,
) {
    val colors = LocalSmruthiColors.current
    var isEditing by remember(record.id) { mutableStateOf(false) }

    if (isEditing) {
        RecordFormContent(
            heading = "Edit ${record.recordType.singular}",
            initialType = record.recordType,
            initialRecord = record,
            onCancel = { isEditing = false },
            onSave = { type, title, subtitle, status, loc, pDate, eDate, notes, tags ->
                onSaveEdit(type, title, subtitle, status, loc, pDate, eDate, notes, tags)
                isEditing = false
            },
        )
        return
    }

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
                text = "${record.recordType.singular} · ${record.status}",
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.primary,
            )
            TextButton(onClick = { isEditing = true }) {
                Text("Edit")
            }
        }
        Text(
            text = record.title,
            style = MaterialTheme.typography.headlineSmall,
            color = MaterialTheme.colorScheme.onSurface,
        )
        if (record.subtitle.isNotBlank()) {
            Text(
                text = "${record.recordType.subtitleHint}: ${record.subtitle}",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        if (record.locationOrStorage.isNotBlank()) {
            Text(
                text = "${record.recordType.locationHint}: ${record.locationOrStorage}",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurface,
            )
        }
        record.primaryDate?.let { d ->
            Text(
                text = "${record.recordType.primaryDateHint.substringBefore(" (")}: $d",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        record.expiryOrNextDate?.let { d ->
            Text(
                text = "${record.recordType.expiryDateHint.substringBefore(" (")}: $d",
                style = MaterialTheme.typography.bodySmall,
                color = Color(0xFFD97706),
                fontWeight = FontWeight.Medium,
            )
        }
        if (record.notes.isNotBlank()) {
            Text(
                text = record.notes,
                style = MaterialTheme.typography.bodyLarge,
                color = MaterialTheme.colorScheme.onSurface,
            )
        }
        if (record.tags.isNotEmpty()) {
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                record.tags.forEach { tag ->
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

        HorizontalDivider(color = colors.subtleBorder)

        EntityPhotosSection(
            entityType = "record",
            entityId = record.id,
            attachments = attachments,
            previews = previews,
            onLoadAttachments = onLoadAttachments,
            onUploadPhoto = onUploadPhoto,
            onDeleteAttachment = onDeleteAttachment,
        )

        HorizontalDivider(color = colors.subtleBorder)

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Button(
                onClick = onCreateReminderTask,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.weight(1f),
            ) {
                Text("Create Reminder")
            }
            OutlinedButton(
                onClick = onAddToCalendar,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.weight(1f),
            ) {
                Text("Add to Calendar")
            }
        }

        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
            TextButton(onClick = onDelete) {
                Text("Delete Record", color = Color(0xFFDC2626))
            }
        }
    }
}

@Composable
private fun RecordFormContent(
    heading: String,
    initialType: RecordType,
    initialRecord: RecordItem?,
    onCancel: () -> Unit,
    onSave: (
        type: RecordType,
        title: String,
        subtitle: String,
        status: String,
        locationOrStorage: String,
        primaryDate: String?,
        expiryOrNextDate: String?,
        notes: String,
        tagsRaw: String,
    ) -> Unit,
) {
    var recordType by remember(initialRecord?.id) { mutableStateOf(initialType) }
    var title by remember(initialRecord?.id) { mutableStateOf(initialRecord?.title.orEmpty()) }
    var subtitle by remember(initialRecord?.id) { mutableStateOf(initialRecord?.subtitle.orEmpty()) }
    var status by remember(initialRecord?.id) { mutableStateOf(initialRecord?.status ?: initialType.defaultStatus) }
    var location by remember(initialRecord?.id) { mutableStateOf(initialRecord?.locationOrStorage.orEmpty()) }
    var primaryDate by remember(initialRecord?.id) { mutableStateOf(initialRecord?.primaryDate.orEmpty()) }
    var expiryDate by remember(initialRecord?.id) { mutableStateOf(initialRecord?.expiryOrNextDate.orEmpty()) }
    var tagsRaw by remember(initialRecord?.id) { mutableStateOf(initialRecord?.tags?.joinToString(", ").orEmpty()) }
    var notes by remember(initialRecord?.id) { mutableStateOf(initialRecord?.notes.orEmpty()) }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 20.dp)
            .padding(bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Text(
            text = heading,
            style = MaterialTheme.typography.titleLarge,
            color = MaterialTheme.colorScheme.onSurface,
        )
        // Template type selector
        Row(
            modifier = Modifier.horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            RecordType.entries.forEach { t ->
                FilterChip(
                    selected = recordType == t,
                    onClick = {
                        recordType = t
                        if (status !in t.statuses) status = t.defaultStatus
                    },
                    label = { Text(t.singular) },
                )
            }
        }
        // Status selector
        Row(
            modifier = Modifier.horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            recordType.statuses.forEach { st ->
                FilterChip(
                    selected = status == st,
                    onClick = { status = st },
                    label = { Text(st.replaceFirstChar { it.uppercase() }) },
                )
            }
        }
        OutlinedTextField(
            value = title,
            onValueChange = { title = it },
            label = { Text("Title") },
            singleLine = true,
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier.fillMaxWidth(),
        )
        OutlinedTextField(
            value = subtitle,
            onValueChange = { subtitle = it },
            label = { Text(recordType.subtitleHint) },
            singleLine = true,
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier.fillMaxWidth(),
        )
        OutlinedTextField(
            value = location,
            onValueChange = { location = it },
            label = { Text(recordType.locationHint) },
            singleLine = true,
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier.fillMaxWidth(),
        )
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            OutlinedTextField(
                value = primaryDate,
                onValueChange = { primaryDate = it },
                label = { Text(recordType.primaryDateHint) },
                singleLine = true,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.weight(1f),
            )
            OutlinedTextField(
                value = expiryDate,
                onValueChange = { expiryDate = it },
                label = { Text(recordType.expiryDateHint) },
                singleLine = true,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.weight(1f),
            )
        }
        OutlinedTextField(
            value = tagsRaw,
            onValueChange = { tagsRaw = it },
            label = { Text("Tags (comma-separated)") },
            singleLine = true,
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier.fillMaxWidth(),
        )
        OutlinedTextField(
            value = notes,
            onValueChange = { notes = it },
            label = { Text("Notes") },
            minLines = 2,
            maxLines = 4,
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier.fillMaxWidth(),
        )
        Spacer(Modifier.height(4.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            OutlinedButton(
                onClick = onCancel,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.weight(1f).height(46.dp),
            ) {
                Text("Cancel")
            }
            Button(
                onClick = {
                    onSave(recordType, title, subtitle, status, location, primaryDate, expiryDate, notes, tagsRaw)
                },
                enabled = title.isNotBlank(),
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.weight(1f).height(46.dp),
            ) {
                Text("Save", style = MaterialTheme.typography.labelLarge)
            }
        }
    }
}
