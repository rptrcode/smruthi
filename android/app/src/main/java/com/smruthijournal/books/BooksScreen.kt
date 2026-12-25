package com.smruthijournal.books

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
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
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
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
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
internal fun BooksScreen(
    state: BooksUiState,
    onSelectStatus: (BookStatus?) -> Unit,
    onToggleLentOnly: () -> Unit,
    onToggleSearch: () -> Unit,
    onSearchQuery: (String) -> Unit,
    onOpenBook: (String?) -> Unit,
    onShowComposer: (Boolean) -> Unit,
    onCreateBook: (
        title: String,
        author: String,
        format: BookFormat,
        language: String,
        status: BookStatus,
        totalPages: Int?,
        currentPage: Int,
        rating: Int?,
        shelfLocation: String,
        lentTo: String,
        tagsRaw: String,
        review: String,
    ) -> Unit,
    onUpdateBook: (BookItem) -> Unit,
    onUpdateProgress: (String, Int) -> Unit,
    onMarkFinished: (String) -> Unit,
    onDeleteBook: (String) -> Unit,
    onAddNote: (bookId: String, noteType: String, pageNumber: Int?, chapter: String, content: String) -> Unit,
    onDeleteNote: (bookId: String, noteId: String) -> Unit,
    onCreateReadingTask: (BookItem) -> Unit,
    mediaState: MediaUiState,
    onLoadBookAttachments: (String) -> Unit,
    onUploadBookPhoto: (String, String, String, ByteArray) -> Unit,
    onDeleteAttachment: (UploadedAttachment) -> Unit,
    onOpenSettings: () -> Unit,
) {
    val colors = LocalSmruthiColors.current

    Box(modifier = Modifier.fillMaxSize()) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .padding(horizontal = 16.dp),
        ) {
            // Header row
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 12.dp, bottom = 8.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column {
                    Text(
                        text = "Books",
                        style = MaterialTheme.typography.headlineMedium,
                        color = MaterialTheme.colorScheme.onBackground,
                    )
                    Text(
                        text = "${state.readingNowCount} reading · ${state.finishedThisYearCount} finished this year",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                Row(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    IconButton(onClick = onToggleSearch) {
                        Icon(
                            painter = painterResource(if (state.isSearchActive) R.drawable.ic_close else R.drawable.ic_search),
                            contentDescription = "Search books",
                            tint = MaterialTheme.colorScheme.onBackground,
                        )
                    }
                    Surface(
                        modifier = Modifier
                            .size(34.dp)
                            .clip(CircleShape)
                            .clickable(onClick = onOpenSettings),
                        shape = CircleShape,
                        color = MaterialTheme.colorScheme.primary,
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Text(
                                text = "S",
                                style = MaterialTheme.typography.labelLarge,
                                fontWeight = FontWeight.Bold,
                                color = Color.White,
                            )
                        }
                    }
                }
            }

            if (state.isSearchActive) {
                OutlinedTextField(
                    value = state.searchQuery,
                    onValueChange = onSearchQuery,
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(bottom = 8.dp),
                    placeholder = { Text("Search title, author, shelf, tags...") },
                    singleLine = true,
                    shape = RoundedCornerShape(14.dp),
                )
            }

            // Shelf filter chips
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState())
                    .padding(bottom = 10.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                FilterChip(
                    selected = state.selectedStatus == null && !state.lentOnly,
                    onClick = { onSelectStatus(null) },
                    label = { Text("All (${state.books.size})") },
                )
                BookStatus.entries.forEach { st ->
                    val cnt = state.countFor(st)
                    FilterChip(
                        selected = state.selectedStatus == st && !state.lentOnly,
                        onClick = { onSelectStatus(st) },
                        label = { Text(if (cnt > 0) "${st.label} ($cnt)" else st.label) },
                    )
                }
                if (state.lentOutCount > 0 || state.lentOnly) {
                    FilterChip(
                        selected = state.lentOnly,
                        onClick = onToggleLentOnly,
                        label = { Text("Lent (${state.lentOutCount})") },
                    )
                }
            }

            // Books list
            if (state.filteredBooks.isEmpty()) {
                SmruthiCard(modifier = Modifier.padding(top = 12.dp)) {
                    Text(
                        text = "No books on this shelf yet.",
                        style = MaterialTheme.typography.titleMedium,
                        color = MaterialTheme.colorScheme.onSurface,
                    )
                    Text(
                        text = "Tap + to add a book, track your pages, or save quotes and highlights.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            } else {
                LazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(bottom = 96.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    items(state.filteredBooks, key = { it.id }) { book ->
                        BookRowCard(
                            book = book,
                            positiveColor = colors.positive,
                            positiveSoft = colors.positiveSoft,
                            onClick = { onOpenBook(book.id) },
                            onQuickPlusTen = { onUpdateProgress(book.id, book.currentPage + 10) },
                        )
                    }
                }
            }
        }

        SmruthiFab(
            onClick = { onShowComposer(true) },
            modifier = Modifier
                .align(Alignment.BottomEnd)
                .padding(end = 18.dp, bottom = 14.dp),
        )
    }

    if (state.showComposer) {
        ModalBottomSheet(
            onDismissRequest = { onShowComposer(false) },
            sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
            containerColor = MaterialTheme.colorScheme.surface,
        ) {
            BookComposerSheet(
                initialStatus = state.selectedStatus ?: BookStatus.TO_READ,
                existing = null,
                onCancel = { onShowComposer(false) },
                onSave = { title, author, fmt, lang, st, total, cur, rating, shelf, lent, tags, review ->
                    onCreateBook(title, author, fmt, lang, st, total, cur, rating, shelf, lent, tags, review)
                },
            )
        }
    }

    state.activeBook?.let { book ->
        ModalBottomSheet(
            onDismissRequest = { onOpenBook(null) },
            sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
            containerColor = MaterialTheme.colorScheme.surface,
        ) {
            BookDetailSheet(
                book = book,
                onUpdateBook = onUpdateBook,
                onUpdateProgress = { nextPage -> onUpdateProgress(book.id, nextPage) },
                onMarkFinished = { onMarkFinished(book.id) },
                onDelete = { onDeleteBook(book.id) },
                onAddNote = { type, page, ch, content -> onAddNote(book.id, type, page, ch, content) },
                onDeleteNote = { noteId -> onDeleteNote(book.id, noteId) },
                onCreateReadingTask = {
                    onOpenBook(null)
                    onCreateReadingTask(book)
                },
                attachments = mediaState.attachmentsFor("book", book.id),
                previews = mediaState.previewsByAttachmentId,
                onLoadAttachments = { onLoadBookAttachments(book.id) },
                onUploadPhoto = { fn, ct, bytes -> onUploadBookPhoto(book.id, fn, ct, bytes) },
                onDeleteAttachment = onDeleteAttachment,
            )
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun BookRowCard(
    book: BookItem,
    positiveColor: Color,
    positiveSoft: Color,
    onClick: () -> Unit,
    onQuickPlusTen: () -> Unit,
) {
    SmruthiCard(
        modifier = Modifier.clickable(onClick = onClick),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Surface(
                shape = RoundedCornerShape(999.dp),
                color = if (book.status == BookStatus.READING || book.status == BookStatus.FINISHED) {
                    positiveSoft
                } else {
                    MaterialTheme.colorScheme.surfaceVariant
                },
            ) {
                Text(
                    text = book.status.label,
                    style = MaterialTheme.typography.labelSmall,
                    color = if (book.status == BookStatus.READING || book.status == BookStatus.FINISHED) {
                        positiveColor
                    } else {
                        MaterialTheme.colorScheme.onSurfaceVariant
                    },
                    modifier = Modifier.padding(horizontal = 9.dp, vertical = 3.dp),
                )
            }
            Text(
                text = "${book.format.label} · ${book.language}",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }

        Text(
            text = book.title,
            style = MaterialTheme.typography.titleMedium,
            color = MaterialTheme.colorScheme.onSurface,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
        )

        if (book.author.isNotBlank()) {
            Text(
                text = "by ${book.author}",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }

        if (book.totalPages != null || book.status == BookStatus.READING) {
            val pct = book.computedProgressPercent
            LinearProgressIndicator(
                progress = { pct / 100f },
                modifier = Modifier
                    .fillMaxWidth()
                    .height(6.dp)
                    .clip(RoundedCornerShape(999.dp)),
            )
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = if (book.totalPages != null) {
                        "${book.currentPage} / ${book.totalPages} pp ($pct%)"
                    } else {
                        "Page ${book.currentPage}"
                    },
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                if (book.status == BookStatus.READING) {
                    TextButton(
                        onClick = onQuickPlusTen,
                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 0.dp),
                    ) {
                        Text("+10p", style = MaterialTheme.typography.labelSmall)
                    }
                }
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            val stars = book.rating?.let { "★".repeat(it) + "☆".repeat(5 - it) } ?: ""
            Text(
                text = stars,
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.primary,
            )
            Text(
                text = if (book.lentTo.isNotBlank()) "Lent to ${book.lentTo}" else "${book.notes.size} notes",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }

        if (book.tags.isNotEmpty()) {
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                book.tags.take(4).forEach { tag ->
                    Surface(
                        shape = RoundedCornerShape(999.dp),
                        color = MaterialTheme.colorScheme.surfaceVariant,
                    ) {
                        Text(
                            text = "#$tag",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp),
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun BookComposerSheet(
    initialStatus: BookStatus,
    existing: BookItem?,
    onCancel: () -> Unit,
    onSave: (
        title: String,
        author: String,
        format: BookFormat,
        language: String,
        status: BookStatus,
        totalPages: Int?,
        currentPage: Int,
        rating: Int?,
        shelfLocation: String,
        lentTo: String,
        tagsRaw: String,
        review: String,
    ) -> Unit,
) {
    var title by remember { mutableStateOf(existing?.title ?: "") }
    var author by remember { mutableStateOf(existing?.author ?: "") }
    var status by remember { mutableStateOf(existing?.status ?: initialStatus) }
    var format by remember { mutableStateOf(existing?.format ?: BookFormat.PHYSICAL) }
    var language by remember { mutableStateOf(existing?.language ?: "English") }
    var currentPageText by remember { mutableStateOf((existing?.currentPage ?: 0).toString()) }
    var totalPagesText by remember { mutableStateOf(existing?.totalPages?.toString() ?: "") }
    var rating by remember { mutableStateOf(existing?.rating) }
    var shelfLocation by remember { mutableStateOf(existing?.shelfLocation ?: "") }
    var lentTo by remember { mutableStateOf(existing?.lentTo ?: "") }
    var tagsRaw by remember { mutableStateOf(existing?.tags?.joinToString(", ") ?: "") }
    var review by remember { mutableStateOf(existing?.review ?: "") }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 18.dp, vertical = 8.dp)
            .padding(bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Text(
            text = if (existing == null) "Add Book" else "Edit Book",
            style = MaterialTheme.typography.titleLarge,
            color = MaterialTheme.colorScheme.onSurface,
        )

        OutlinedTextField(
            value = title,
            onValueChange = { title = it },
            label = { Text("Title *") },
            modifier = Modifier.fillMaxWidth(),
            singleLine = true,
        )
        OutlinedTextField(
            value = author,
            onValueChange = { author = it },
            label = { Text("Author") },
            modifier = Modifier.fillMaxWidth(),
            singleLine = true,
        )

        Text("Shelf / Status", style = MaterialTheme.typography.labelMedium)
        Row(
            modifier = Modifier.horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            BookStatus.entries.forEach { st ->
                FilterChip(
                    selected = status == st,
                    onClick = { status = st },
                    label = { Text(st.label) },
                )
            }
        }

        Text("Format", style = MaterialTheme.typography.labelMedium)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            BookFormat.entries.forEach { fmt ->
                FilterChip(
                    selected = format == fmt,
                    onClick = { format = fmt },
                    label = { Text(fmt.label) },
                )
            }
        }

        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            OutlinedTextField(
                value = currentPageText,
                onValueChange = { currentPageText = it.filter(Char::isDigit) },
                label = { Text("Current Page") },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                modifier = Modifier.weight(1f),
                singleLine = true,
            )
            OutlinedTextField(
                value = totalPagesText,
                onValueChange = { totalPagesText = it.filter(Char::isDigit) },
                label = { Text("Total Pages") },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                modifier = Modifier.weight(1f),
                singleLine = true,
            )
        }

        Text("Rating", style = MaterialTheme.typography.labelMedium)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            FilterChip(
                selected = rating == null,
                onClick = { rating = null },
                label = { Text("None") },
            )
            (1..5).forEach { star ->
                FilterChip(
                    selected = rating == star,
                    onClick = { rating = star },
                    label = { Text("${star}★") },
                )
            }
        }

        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            OutlinedTextField(
                value = language,
                onValueChange = { language = it },
                label = { Text("Language") },
                modifier = Modifier.weight(1f),
                singleLine = true,
            )
            OutlinedTextField(
                value = shelfLocation,
                onValueChange = { shelfLocation = it },
                label = { Text("Shelf / Location") },
                modifier = Modifier.weight(1f),
                singleLine = true,
            )
        }

        OutlinedTextField(
            value = lentTo,
            onValueChange = { lentTo = it },
            label = { Text("Lent to (leave blank if with you)") },
            modifier = Modifier.fillMaxWidth(),
            singleLine = true,
        )

        OutlinedTextField(
            value = tagsRaw,
            onValueChange = { tagsRaw = it },
            label = { Text("Tags (comma-separated)") },
            modifier = Modifier.fillMaxWidth(),
            singleLine = true,
        )

        OutlinedTextField(
            value = review,
            onValueChange = { review = it },
            label = { Text("Review / Summary") },
            modifier = Modifier.fillMaxWidth(),
            minLines = 2,
        )

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.End,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            TextButton(onClick = onCancel) { Text("Cancel") }
            Spacer(Modifier.size(8.dp))
            Button(
                onClick = {
                    onSave(
                        title,
                        author,
                        format,
                        language,
                        status,
                        totalPagesText.toIntOrNull(),
                        currentPageText.toIntOrNull() ?: 0,
                        rating,
                        shelfLocation,
                        lentTo,
                        tagsRaw,
                        review,
                    )
                },
                enabled = title.isNotBlank(),
            ) {
                Text(if (existing == null) "Add Book" else "Save")
            }
        }
    }
}

@Composable
private fun BookDetailSheet(
    book: BookItem,
    onUpdateBook: (BookItem) -> Unit,
    onUpdateProgress: (Int) -> Unit,
    onMarkFinished: () -> Unit,
    onDelete: () -> Unit,
    onAddNote: (noteType: String, pageNumber: Int?, chapter: String, content: String) -> Unit,
    onDeleteNote: (String) -> Unit,
    onCreateReadingTask: () -> Unit,
    attachments: List<UploadedAttachment>,
    previews: Map<String, ImageBitmap>,
    onLoadAttachments: () -> Unit,
    onUploadPhoto: (String, String, ByteArray) -> Unit,
    onDeleteAttachment: (UploadedAttachment) -> Unit,
) {
    var editing by remember { mutableStateOf(false) }
    var pageInput by remember(book.id, book.currentPage) { mutableStateOf(book.currentPage.toString()) }
    var noteType by remember { mutableStateOf("quote") }
    var notePage by remember { mutableStateOf("") }
    var noteContent by remember { mutableStateOf("") }

    if (editing) {
        BookComposerSheet(
            initialStatus = book.status,
            existing = book,
            onCancel = { editing = false },
            onSave = { title, author, fmt, lang, st, total, cur, rating, shelf, lent, tagsRaw, review ->
                val tags = tagsRaw.split(",").map { it.trim() }.filter { it.isNotEmpty() }
                onUpdateBook(
                    book.copy(
                        title = title.trim(),
                        author = author.trim(),
                        format = fmt,
                        language = lang.trim().ifEmpty { "English" },
                        status = st,
                        totalPages = total,
                        currentPage = cur,
                        rating = rating,
                        shelfLocation = shelf.trim(),
                        lentTo = lent.trim(),
                        tags = tags,
                        review = review.trim(),
                    ),
                )
                editing = false
            },
        )
        return
    }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 18.dp, vertical = 8.dp)
            .padding(bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "${book.status.label} · ${book.format.label} · ${book.language}",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.primary,
                )
                Text(
                    text = book.title,
                    style = MaterialTheme.typography.titleLarge,
                    color = MaterialTheme.colorScheme.onSurface,
                )
                if (book.author.isNotBlank()) {
                    Text(
                        text = "by ${book.author}",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
            TextButton(onClick = { editing = true }) { Text("Edit") }
        }

        // Progress card
        Surface(
            shape = RoundedCornerShape(14.dp),
            color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f),
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                val pct = book.computedProgressPercent
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Text("Progress", style = MaterialTheme.typography.labelLarge)
                    Text(
                        text = if (book.totalPages != null) "${book.currentPage}/${book.totalPages} pp ($pct%)" else "Page ${book.currentPage}",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                LinearProgressIndicator(
                    progress = { pct / 100f },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(8.dp)
                        .clip(RoundedCornerShape(999.dp)),
                )
                Row(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    OutlinedTextField(
                        value = pageInput,
                        onValueChange = { pageInput = it.filter(Char::isDigit) },
                        label = { Text("Page") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        modifier = Modifier.weight(1f),
                        singleLine = true,
                    )
                    Button(
                        onClick = { onUpdateProgress(pageInput.toIntOrNull() ?: book.currentPage) },
                    ) {
                        Text("Save")
                    }
                    if (book.status != BookStatus.FINISHED) {
                        OutlinedButton(onClick = onMarkFinished) {
                            Text("Finish")
                        }
                    }
                }
            }
        }

        if (book.shelfLocation.isNotBlank() || book.lentTo.isNotBlank() || book.startedOn != null || book.finishedOn != null) {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                if (book.shelfLocation.isNotBlank()) {
                    Text("Shelf: ${book.shelfLocation}", style = MaterialTheme.typography.bodySmall)
                }
                if (book.lentTo.isNotBlank()) {
                    Text(
                        "Lent to: ${book.lentTo}${book.lentOn?.let { " ($it)" } ?: ""}",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.primary,
                    )
                }
                if (book.startedOn != null) {
                    Text("Started: ${book.startedOn}", style = MaterialTheme.typography.bodySmall)
                }
                if (book.finishedOn != null) {
                    Text("Finished: ${book.finishedOn}", style = MaterialTheme.typography.bodySmall)
                }
            }
        }

        if (book.review.isNotBlank()) {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text("Review & Summary", style = MaterialTheme.typography.labelLarge)
                Text(book.review, style = MaterialTheme.typography.bodyMedium)
            }
        }

        HorizontalDivider()

        // Quotes & Highlights
        Text("Quotes & Highlights (${book.notes.size})", style = MaterialTheme.typography.titleMedium)
        book.notes.forEach { n ->
            Surface(
                shape = RoundedCornerShape(12.dp),
                color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f),
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(10.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            text = buildString {
                                append(n.noteType.replaceFirstChar { it.uppercase() })
                                if (n.pageNumber != null) append(" · p.${n.pageNumber}")
                                if (n.chapter.isNotBlank()) append(" · ${n.chapter}")
                            },
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.primary,
                        )
                        TextButton(
                            onClick = { onDeleteNote(n.id) },
                            contentPadding = PaddingValues(horizontal = 6.dp, vertical = 0.dp),
                        ) {
                            Text("Remove", style = MaterialTheme.typography.labelSmall)
                        }
                    }
                    Text(n.content, style = MaterialTheme.typography.bodySmall)
                }
            }
        }

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("quote" to "Quote", "note" to "Note", "summary" to "Summary").forEach { (k, label) ->
                FilterChip(
                    selected = noteType == k,
                    onClick = { noteType = k },
                    label = { Text(label) },
                )
            }
        }
        Row(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            OutlinedTextField(
                value = notePage,
                onValueChange = { notePage = it.filter(Char::isDigit) },
                label = { Text("Pg") },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                modifier = Modifier.weight(0.28f),
                singleLine = true,
            )
            OutlinedTextField(
                value = noteContent,
                onValueChange = { noteContent = it },
                label = { Text("Add quote or note...") },
                modifier = Modifier.weight(0.72f),
                singleLine = true,
            )
        }
        Button(
            onClick = {
                onAddNote(noteType, notePage.toIntOrNull(), "", noteContent)
                noteContent = ""
                notePage = ""
            },
            enabled = noteContent.isNotBlank(),
        ) {
            Text("Save Note")
        }

        HorizontalDivider()

        EntityPhotosSection(
            entityType = "book",
            entityId = book.id,
            attachments = attachments,
            previews = previews,
            onLoadAttachments = onLoadAttachments,
            onUploadPhoto = onUploadPhoto,
            onDeleteAttachment = onDeleteAttachment,
        )

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            OutlinedButton(onClick = onCreateReadingTask) {
                Text("Reading Task")
            }
            TextButton(onClick = onDelete) {
                Text("Delete Book", color = MaterialTheme.colorScheme.error)
            }
        }
    }
}
