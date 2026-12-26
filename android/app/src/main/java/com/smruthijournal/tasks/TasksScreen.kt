package com.smruthijournal.tasks

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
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
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.smruthijournal.media.EntityPhotosSection
import com.smruthijournal.media.MediaUiState
import com.smruthijournal.media.UploadedAttachment
import com.smruthijournal.ui.components.SmruthiCard
import com.smruthijournal.ui.components.SmruthiFab
import com.smruthijournal.ui.theme.LocalSmruthiColors

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun TasksScreen(
    state: TasksUiState,
    defaultPriority: Int = 4,
    onSelectView: (TaskViewFilter) -> Unit,
    onSelectProject: (String?) -> Unit,
    onToggleGroupByProject: () -> Unit = {},
    onOpenTask: (String?) -> Unit,
    onShowComposer: (Boolean) -> Unit,
    onShowProjectDialog: (Boolean) -> Unit,
    onCreateProject: (String) -> Unit,
    onCreateProjectOutline: (
        name: String,
        status: ProjectStatus,
        description: String,
        tasks: List<OutlineTaskDraft>,
    ) -> Unit = { name, _, _, _ -> onCreateProject(name) },
    onCreateTask: (
        title: String,
        description: String,
        dueDate: String?,
        reminderTime: String?,
        priority: Int,
        projectId: String?,
        recurrence: TaskRecurrence,
        subtasks: List<String>,
    ) -> Unit,
    onUpdateTaskReminder: (String, String?) -> Unit = { _, _ -> },
    onAddToCalendar: (TaskItem) -> Unit = {},
    onToggleTask: (String) -> Unit,
    onDeleteTask: (String) -> Unit,
    onAddSubtask: (String, String) -> Unit,
    onToggleSubtask: (String, String, Boolean) -> Unit,
    onDeleteSubtask: (String, String) -> Unit,
    onOpenSourceNote: (String) -> Unit,
    mediaState: MediaUiState = MediaUiState(),
    onLoadTaskAttachments: (String) -> Unit = {},
    onUploadTaskPhoto: (taskId: String, filename: String, contentType: String, bytes: ByteArray) -> Unit = { _, _, _, _ -> },
    onDeleteAttachment: (UploadedAttachment) -> Unit = {},
) {
    var collapsedProjectKeys by remember { mutableStateOf(setOf<String>()) }
    var collapsedTaskIds by remember { mutableStateOf(setOf<String>()) }
    var composerProjectOverride by remember { mutableStateOf<String?>(null) }

    Box(modifier = Modifier.fillMaxSize()) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .padding(horizontal = 18.dp, vertical = 14.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            // Header
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        text = "Tasks",
                        style = MaterialTheme.typography.headlineMedium,
                        color = MaterialTheme.colorScheme.onBackground,
                    )
                    Text(
                        text = "${state.visibleTasks.size} in ${state.selectedView.label}",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                OutlinedButton(
                    onClick = { onShowProjectDialog(true) },
                    shape = RoundedCornerShape(12.dp),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                ) {
                    Text("+ Idea / Project", style = MaterialTheme.typography.labelMedium)
                }
            }

            // View tabs: Today / Upcoming / Someday / Done
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                TaskViewFilter.entries.forEach { view ->
                    FilterChip(
                        selected = state.selectedView == view,
                        onClick = { onSelectView(view) },
                        label = { Text(view.label) },
                    )
                }
            }

            // Project filter chips + Tree View toggle
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                FilterChip(
                    selected = state.groupByProject,
                    onClick = onToggleGroupByProject,
                    label = { Text(if (state.groupByProject) "Tree" else "Flat") },
                )
                if (state.groupByProject) {
                    val anyCollapsed = collapsedProjectKeys.isNotEmpty()
                    FilterChip(
                        selected = false,
                        onClick = {
                            collapsedProjectKeys = if (anyCollapsed) {
                                collapsedTaskIds = emptySet()
                                emptySet()
                            } else {
                                state.projects.map { it.id }.toSet() + "__inbox__"
                            }
                        },
                        label = { Text(if (anyCollapsed) "Expand All" else "Collapse All") },
                    )
                }
                if (state.projects.isNotEmpty()) {
                    FilterChip(
                        selected = state.selectedProjectId == null,
                        onClick = { onSelectProject(null) },
                        label = { Text("All Projects") },
                    )
                    state.projects.forEach { project ->
                        val suffix = if (project.status == ProjectStatus.IDEA) " · Idea" else ""
                        FilterChip(
                            selected = state.selectedProjectId == project.id,
                            onClick = {
                                onSelectProject(if (state.selectedProjectId == project.id) null else project.id)
                            },
                            label = { Text("${project.name}$suffix") },
                        )
                    }
                }
            }

            // Build tree groups (including empty projects when viewing All)
            val treeGroups = remember(state.projects, state.visibleTasks, state.selectedProjectId, state.selectedView) {
                val map = linkedMapOf<String, MutableList<TaskItem>>()
                val targetProjects = state.selectedProjectId?.let { pid ->
                    state.projects.filter { it.id == pid }
                } ?: state.projects
                if (state.selectedView == TaskViewFilter.ALL) {
                    targetProjects.forEach { map[it.id] = mutableListOf() }
                }
                state.visibleTasks.forEach { task ->
                    val key = task.projectId ?: "__inbox__"
                    map.getOrPut(key) { mutableListOf() }.add(task)
                }
                map
            }

            // Task list / Tree
            if (state.visibleTasks.isEmpty() && (!state.groupByProject || treeGroups.isEmpty())) {
                SmruthiCard {
                    Text(
                        text = "Nothing in ${state.selectedView.label}",
                        style = MaterialTheme.typography.titleMedium,
                        color = MaterialTheme.colorScheme.onSurface,
                    )
                    Text(
                        text = "Tap + to add a task, or tap + Idea / Project to outline a project with multiple tasks and subtasks.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            } else {
                LazyColumn(
                    modifier = Modifier.weight(1f),
                    contentPadding = PaddingValues(bottom = 84.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    if (state.groupByProject) {
                        treeGroups.forEach { (groupKey, groupTasks) ->
                            val proj = if (groupKey == "__inbox__") null else state.projectById(groupKey)
                            val isCollapsed = groupKey in collapsedProjectKeys
                            val dotColor = parseHexColor(proj?.color, Color(0xFF94A3B8))
                            val heading = proj?.name ?: "Inbox (No Project)"
                            val stageLabel = when (proj?.status) {
                                ProjectStatus.IDEA -> "Idea"
                                ProjectStatus.PAUSED -> "Paused"
                                ProjectStatus.COMPLETED -> "Done"
                                else -> null
                            }
                            val subCount = groupTasks.sumOf { it.subtasks.size }

                            item(key = "tree-proj-$groupKey") {
                                SmruthiCard(
                                    onClick = {
                                        collapsedProjectKeys = if (isCollapsed) {
                                            collapsedProjectKeys - groupKey
                                        } else {
                                            collapsedProjectKeys + groupKey
                                        }
                                    },
                                    contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
                                ) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    ) {
                                        Text(
                                            text = if (isCollapsed) "▸" else "▾",
                                            style = MaterialTheme.typography.titleSmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        )
                                        Box(
                                            modifier = Modifier
                                                .size(10.dp)
                                                .clip(CircleShape)
                                                .background(dotColor),
                                        )
                                        Column(modifier = Modifier.weight(1f)) {
                                            Row(
                                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                                                verticalAlignment = Alignment.CenterVertically,
                                            ) {
                                                Text(
                                                    text = heading,
                                                    style = MaterialTheme.typography.titleSmall,
                                                    fontWeight = FontWeight.Bold,
                                                    color = MaterialTheme.colorScheme.onSurface,
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis,
                                                )
                                                stageLabel?.let { st ->
                                                    Surface(
                                                        shape = RoundedCornerShape(999.dp),
                                                        color = MaterialTheme.colorScheme.secondaryContainer,
                                                    ) {
                                                        Text(
                                                            text = st,
                                                            style = MaterialTheme.typography.labelSmall,
                                                            color = MaterialTheme.colorScheme.onSecondaryContainer,
                                                            modifier = Modifier.padding(horizontal = 6.dp, vertical = 1.dp),
                                                        )
                                                    }
                                                }
                                            }
                                            Text(
                                                text = buildString {
                                                    append("${groupTasks.size} task${if (groupTasks.size == 1) "" else "s"}")
                                                    if (subCount > 0) append(" · $subCount subtask${if (subCount == 1) "" else "s"}")
                                                },
                                                style = MaterialTheme.typography.labelSmall,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            )
                                        }
                                        TextButton(
                                            onClick = {
                                                composerProjectOverride = proj?.id
                                                onShowComposer(true)
                                            },
                                            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp),
                                        ) {
                                            Text("+ Task", style = MaterialTheme.typography.labelSmall)
                                        }
                                    }
                                }
                            }

                            if (!isCollapsed) {
                                if (groupTasks.isEmpty()) {
                                    item(key = "tree-empty-$groupKey") {
                                        Text(
                                            text = "└ No tasks yet — tap + Task above",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            modifier = Modifier.padding(start = 24.dp, bottom = 4.dp),
                                        )
                                    }
                                } else {
                                    items(groupTasks, key = { "tree-task-${it.id}" }) { task ->
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .padding(start = 14.dp),
                                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                                        ) {
                                            Box(
                                                modifier = Modifier
                                                    .padding(top = 18.dp)
                                                    .width(10.dp)
                                                    .height(2.dp)
                                                    .background(MaterialTheme.colorScheme.outlineVariant),
                                            )
                                            Box(modifier = Modifier.weight(1f)) {
                                                TaskRowCard(
                                                    task = task,
                                                    project = null,
                                                    todayIso = state.todayIso,
                                                    expanded = task.id !in collapsedTaskIds,
                                                    onToggleExpand = {
                                                        collapsedTaskIds = if (task.id in collapsedTaskIds) {
                                                            collapsedTaskIds - task.id
                                                        } else {
                                                            collapsedTaskIds + task.id
                                                        }
                                                    },
                                                    onToggleSubtask = { subId, checked ->
                                                        onToggleSubtask(task.id, subId, checked)
                                                    },
                                                    onToggle = { onToggleTask(task.id) },
                                                    onClick = { onOpenTask(task.id) },
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    } else {
                        items(state.visibleTasks, key = { it.id }) { task ->
                            TaskRowCard(
                                task = task,
                                project = state.projectById(task.projectId),
                                todayIso = state.todayIso,
                                expanded = task.id !in collapsedTaskIds,
                                onToggleExpand = {
                                    collapsedTaskIds = if (task.id in collapsedTaskIds) {
                                        collapsedTaskIds - task.id
                                    } else {
                                        collapsedTaskIds + task.id
                                    }
                                },
                                onToggleSubtask = { subId, checked -> onToggleSubtask(task.id, subId, checked) },
                                onToggle = { onToggleTask(task.id) },
                                onClick = { onOpenTask(task.id) },
                            )
                        }
                    }
                }
            }
        }

        SmruthiFab(
            onClick = {
                composerProjectOverride = state.selectedProjectId
                onShowComposer(true)
            },
            modifier = Modifier
                .align(Alignment.BottomEnd)
                .padding(end = 20.dp, bottom = 20.dp),
        )
    }

    // New Project / Idea Outline Sheet
    if (state.showProjectDialog) {
        ModalBottomSheet(
            onDismissRequest = { onShowProjectDialog(false) },
            sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
            containerColor = MaterialTheme.colorScheme.surface,
        ) {
            ProjectIdeaOutlineSheet(
                onCancel = { onShowProjectDialog(false) },
                onSave = { name, status, desc, tasks ->
                    onCreateProjectOutline(name, status, desc, tasks)
                },
            )
        }
    }

    // Task Detail Sheet
    state.activeTask?.let { task ->
        ModalBottomSheet(
            onDismissRequest = { onOpenTask(null) },
            sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
            containerColor = MaterialTheme.colorScheme.surface,
        ) {
            TaskDetailSheetContent(
                task = task,
                project = state.projectById(task.projectId),
                onToggleTask = { onToggleTask(task.id) },
                onAddSubtask = { title -> onAddSubtask(task.id, title) },
                onToggleSubtask = { subId, checked -> onToggleSubtask(task.id, subId, checked) },
                onDeleteSubtask = { subId -> onDeleteSubtask(task.id, subId) },
                onOpenSourceNote = task.sourceEntryId?.let { entryId ->
                    {
                        onOpenTask(null)
                        onOpenSourceNote(entryId)
                    }
                },
                onUpdateReminderTime = { time -> onUpdateTaskReminder(task.id, time) },
                onAddToCalendar = { onAddToCalendar(task) },
                attachments = mediaState.attachmentsFor("task", task.id),
                previews = mediaState.previewsByAttachmentId,
                onLoadAttachments = { onLoadTaskAttachments(task.id) },
                onUploadPhoto = { filename, contentType, bytes ->
                    onUploadTaskPhoto(task.id, filename, contentType, bytes)
                },
                onDeleteAttachment = onDeleteAttachment,
                onDeleteTask = { onDeleteTask(task.id) },
            )
        }
    }

    // New Task Sheet
    if (state.showComposer) {
        ModalBottomSheet(
            onDismissRequest = { onShowComposer(false) },
            sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
            containerColor = MaterialTheme.colorScheme.surface,
        ) {
            NewTaskSheetContent(
                projects = state.projects,
                initialProjectId = composerProjectOverride ?: state.selectedProjectId,
                initialPriority = defaultPriority,
                onSave = onCreateTask,
            )
        }
    }
}

@Composable
private fun TaskRowCard(
    task: TaskItem,
    project: TaskProject?,
    todayIso: String,
    expanded: Boolean = false,
    onToggleExpand: () -> Unit = {},
    onToggleSubtask: (String, Boolean) -> Unit = { _, _ -> },
    onToggle: () -> Unit,
    onClick: () -> Unit,
) {
    val ringColor = priorityColor(task.priority)
    val isOverdue = !task.isCompleted && task.dueDate != null && task.dueDate < todayIso
    SmruthiCard(
        onClick = onClick,
        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 12.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Box(
                modifier = Modifier
                    .size(24.dp)
                    .clip(CircleShape)
                    .background(if (task.isCompleted) ringColor else Color.Transparent)
                    .border(BorderStroke(2.dp, ringColor), CircleShape)
                    .clickable(onClick = onToggle),
                contentAlignment = Alignment.Center,
            ) {
                if (task.isCompleted) {
                    Text("✓", color = Color.White, style = MaterialTheme.typography.labelSmall)
                }
            }

            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    text = task.title,
                    style = MaterialTheme.typography.titleSmall,
                    color = if (task.isCompleted) {
                        MaterialTheme.colorScheme.onSurfaceVariant
                    } else {
                        MaterialTheme.colorScheme.onSurface
                    },
                    textDecoration = if (task.isCompleted) TextDecoration.LineThrough else TextDecoration.None,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
                Row(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    task.dueDate?.let { due ->
                        val dueLabel = if (due == todayIso) "Today" else due
                        val timeSuffix = task.reminderTime?.let { " · $it" } ?: ""
                        Text(
                            text = dueLabel + timeSuffix,
                            style = MaterialTheme.typography.labelSmall,
                            color = if (isOverdue) Color(0xFFDC2626) else MaterialTheme.colorScheme.primary,
                            fontWeight = FontWeight.Medium,
                        )
                    }
                    project?.let { proj ->
                        Surface(
                            shape = RoundedCornerShape(999.dp),
                            color = MaterialTheme.colorScheme.primaryContainer,
                        ) {
                            Text(
                                text = proj.name,
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onPrimaryContainer,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp),
                            )
                        }
                    }
                    if (task.subtasks.isNotEmpty()) {
                        Surface(
                            modifier = Modifier
                                .clip(RoundedCornerShape(999.dp))
                                .clickable(onClick = onToggleExpand),
                            shape = RoundedCornerShape(999.dp),
                            color = MaterialTheme.colorScheme.surfaceVariant,
                        ) {
                            Text(
                                text = "${if (expanded) "▾" else "▸"} ${task.completedSubtaskCount}/${task.subtasks.size}",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.padding(horizontal = 7.dp, vertical = 2.dp),
                            )
                        }
                    }
                    if (task.sourceEntryId != null) {
                        Text(
                            text = "From note",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.secondary,
                        )
                    }
                }
            }
        }

        if (expanded && task.subtasks.isNotEmpty()) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(start = 32.dp, top = 6.dp),
                verticalArrangement = Arrangement.spacedBy(2.dp),
            ) {
                task.subtasks.forEach { sub ->
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { onToggleSubtask(sub.id, !sub.isCompleted) },
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Checkbox(
                            checked = sub.isCompleted,
                            onCheckedChange = { checked -> onToggleSubtask(sub.id, checked) },
                            modifier = Modifier.size(32.dp),
                        )
                        Text(
                            text = sub.title,
                            style = MaterialTheme.typography.bodySmall,
                            textDecoration = if (sub.isCompleted) TextDecoration.LineThrough else TextDecoration.None,
                            color = if (sub.isCompleted) {
                                MaterialTheme.colorScheme.onSurfaceVariant
                            } else {
                                MaterialTheme.colorScheme.onSurface
                            },
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun ProjectIdeaOutlineSheet(
    onCancel: () -> Unit,
    onSave: (String, ProjectStatus, String, List<OutlineTaskDraft>) -> Unit,
) {
    var name by remember { mutableStateOf("") }
    var status by remember { mutableStateOf(ProjectStatus.IDEA) }
    var description by remember { mutableStateOf("") }
    var taskRows by remember { mutableStateOf(listOf("" to "")) } // (title, subtasksLines)

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 18.dp, vertical = 8.dp)
            .padding(bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Text(
            text = "New Project / Idea",
            style = MaterialTheme.typography.titleLarge,
            color = MaterialTheme.colorScheme.onSurface,
        )
        OutlinedTextField(
            value = name,
            onValueChange = { name = it },
            label = { Text("Project or Idea name *") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth(),
        )
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            ProjectStatus.entries.forEach { st ->
                FilterChip(
                    selected = status == st,
                    onClick = { status = st },
                    label = { Text(st.label) },
                )
            }
        }
        OutlinedTextField(
            value = description,
            onValueChange = { description = it },
            label = { Text("Idea notes / goal (optional)") },
            minLines = 2,
            modifier = Modifier.fillMaxWidth(),
        )

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("Tasks & Subtasks", style = MaterialTheme.typography.titleSmall)
            TextButton(onClick = { taskRows = taskRows + ("" to "") }) {
                Text("+ Add Task")
            }
        }

        taskRows.forEachIndexed { idx, (taskTitle, subsText) ->
            Surface(
                shape = RoundedCornerShape(12.dp),
                color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f),
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(10.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        OutlinedTextField(
                            value = taskTitle,
                            onValueChange = { next ->
                                taskRows = taskRows.mapIndexed { i, pair ->
                                    if (i == idx) next to pair.second else pair
                                }
                            },
                            label = { Text("Task ${idx + 1}") },
                            singleLine = true,
                            modifier = Modifier.weight(1f),
                        )
                        if (taskRows.size > 1) {
                            TextButton(onClick = {
                                taskRows = taskRows.filterIndexed { i, _ -> i != idx }
                            }) {
                                Text("✕")
                            }
                        }
                    }
                    OutlinedTextField(
                        value = subsText,
                        onValueChange = { next ->
                            taskRows = taskRows.mapIndexed { i, pair ->
                                if (i == idx) pair.first to next else pair
                            }
                        },
                        label = { Text("Subtasks (one per line)") },
                        minLines = 2,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.End,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            TextButton(onClick = onCancel) { Text("Cancel") }
            Spacer(Modifier.width(8.dp))
            Button(
                onClick = {
                    val drafts = taskRows
                        .filter { it.first.isNotBlank() }
                        .map { (t, subs) ->
                            OutlineTaskDraft(
                                title = t.trim(),
                                subtasks = subs.lines().map { it.trim() }.filter { it.isNotEmpty() },
                            )
                        }
                    onSave(name, status, description, drafts)
                },
                enabled = name.isNotBlank(),
            ) {
                Text("Create")
            }
        }
    }
}

@Composable
private fun TaskDetailSheetContent(
    task: TaskItem,
    project: TaskProject?,
    onToggleTask: () -> Unit,
    onAddSubtask: (String) -> Unit,
    onToggleSubtask: (String, Boolean) -> Unit,
    onDeleteSubtask: (String) -> Unit,
    onOpenSourceNote: (() -> Unit)?,
    onUpdateReminderTime: (String?) -> Unit,
    onAddToCalendar: () -> Unit,
    attachments: List<UploadedAttachment>,
    previews: Map<String, androidx.compose.ui.graphics.ImageBitmap>,
    onLoadAttachments: () -> Unit,
    onUploadPhoto: (filename: String, contentType: String, bytes: ByteArray) -> Unit,
    onDeleteAttachment: (UploadedAttachment) -> Unit,
    onDeleteTask: () -> Unit,
) {
    val colors = LocalSmruthiColors.current
    var newSubtask by remember { mutableStateOf("") }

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
                text = "P${task.priority}" + (project?.let { " · ${it.name}" } ?: "") +
                    (task.dueDate?.let { " · $it" } ?: " · Someday"),
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.primary,
            )
            TextButton(onClick = onToggleTask) {
                Text(if (task.isCompleted) "Reopen" else "Complete")
            }
        }

        Text(
            text = task.title,
            style = MaterialTheme.typography.headlineSmall,
            color = MaterialTheme.colorScheme.onSurface,
        )

        if (task.description.isNotBlank()) {
            Text(
                text = task.description,
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            OutlinedButton(
                onClick = onAddToCalendar,
                shape = RoundedCornerShape(12.dp),
            ) {
                Text("Add to Calendar")
            }
            onOpenSourceNote?.let { openNote ->
                OutlinedButton(
                    onClick = openNote,
                    shape = RoundedCornerShape(12.dp),
                ) {
                    Text("Source Note")
                }
            }
        }

        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(
                text = "Reminder time" + (task.reminderTime?.let { " ($it)" } ?: " (Default)"),
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                listOf<String?>(null, "09:00", "13:00", "18:00", "20:00").forEach { slot ->
                    FilterChip(
                        selected = task.reminderTime == slot,
                        onClick = { onUpdateReminderTime(slot) },
                        label = { Text(slot ?: "Default") },
                    )
                }
            }
        }

        HorizontalDivider(color = colors.subtleBorder)

        Text(
            text = "Subtasks (${task.completedSubtaskCount}/${task.subtasks.size})",
            style = MaterialTheme.typography.titleSmall,
            color = MaterialTheme.colorScheme.onSurface,
        )

        task.subtasks.forEach { sub ->
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Row(
                    modifier = Modifier
                        .weight(1f)
                        .clickable { onToggleSubtask(sub.id, !sub.isCompleted) },
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Checkbox(
                        checked = sub.isCompleted,
                        onCheckedChange = { onToggleSubtask(sub.id, it) },
                    )
                    Text(
                        text = sub.title,
                        style = MaterialTheme.typography.bodyMedium,
                        textDecoration = if (sub.isCompleted) TextDecoration.LineThrough else TextDecoration.None,
                        color = if (sub.isCompleted) {
                            MaterialTheme.colorScheme.onSurfaceVariant
                        } else {
                            MaterialTheme.colorScheme.onSurface
                        },
                    )
                }
                TextButton(onClick = { onDeleteSubtask(sub.id) }) {
                    Text("×", color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            OutlinedTextField(
                value = newSubtask,
                onValueChange = { newSubtask = it },
                label = { Text("Add subtask") },
                singleLine = true,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.weight(1f),
            )
            Button(
                onClick = {
                    onAddSubtask(newSubtask)
                    newSubtask = ""
                },
                enabled = newSubtask.isNotBlank(),
                shape = RoundedCornerShape(12.dp),
            ) {
                Text("Add")
            }
        }

        HorizontalDivider(color = colors.subtleBorder)

        EntityPhotosSection(
            entityType = "task",
            entityId = task.id,
            attachments = attachments,
            previews = previews,
            onLoadAttachments = onLoadAttachments,
            onUploadPhoto = onUploadPhoto,
            onDeleteAttachment = onDeleteAttachment,
        )

        HorizontalDivider(color = colors.subtleBorder)

        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
            TextButton(onClick = onDeleteTask) {
                Text("Delete Task", color = Color(0xFFDC2626))
            }
        }
    }
}

@Composable
private fun NewTaskSheetContent(
    projects: List<TaskProject>,
    initialProjectId: String?,
    initialPriority: Int,
    onSave: (
        title: String,
        description: String,
        dueDate: String?,
        reminderTime: String?,
        priority: Int,
        projectId: String?,
        recurrence: TaskRecurrence,
        subtasks: List<String>,
    ) -> Unit,
) {
    var title by remember { mutableStateOf("") }
    var description by remember { mutableStateOf("") }
    var dueDate by remember { mutableStateOf<String?>(currentIsoDate()) }
    var reminderTime by remember { mutableStateOf<String?>(null) }
    var priority by remember { mutableIntStateOf(initialPriority.coerceIn(1, 4)) }
    var projectId by remember { mutableStateOf(initialProjectId) }
    var recurrence by remember { mutableStateOf(TaskRecurrence.NONE) }
    var subtasksRaw by remember { mutableStateOf("") }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 20.dp)
            .padding(bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Text(
            text = "New Task",
            style = MaterialTheme.typography.titleLarge,
            color = MaterialTheme.colorScheme.onSurface,
        )
        OutlinedTextField(
            value = title,
            onValueChange = { title = it },
            label = { Text("Task title") },
            singleLine = true,
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier.fillMaxWidth(),
        )
        OutlinedTextField(
            value = description,
            onValueChange = { description = it },
            label = { Text("Notes / description (optional)") },
            minLines = 2,
            maxLines = 3,
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier.fillMaxWidth(),
        )
        // Quick due date picks
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            val today = currentIsoDate(0)
            val tomorrow = currentIsoDate(1)
            FilterChip(
                selected = dueDate == today,
                onClick = { dueDate = today },
                label = { Text("Today") },
            )
            FilterChip(
                selected = dueDate == tomorrow,
                onClick = { dueDate = tomorrow },
                label = { Text("Tomorrow") },
            )
            FilterChip(
                selected = dueDate == null,
                onClick = { dueDate = null },
                label = { Text("Someday") },
            )
        }
        // Optional reminder time picks
        Row(
            modifier = Modifier.horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            listOf<String?>(null, "09:00", "13:00", "18:00", "20:00").forEach { slot ->
                FilterChip(
                    selected = reminderTime == slot,
                    onClick = { reminderTime = slot },
                    label = { Text(slot ?: "Default time") },
                )
            }
        }
        // Priority row
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            (1..4).forEach { p ->
                FilterChip(
                    selected = priority == p,
                    onClick = { priority = p },
                    label = { Text("P$p") },
                )
            }
        }
        // Recurrence row
        Row(
            modifier = Modifier.horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            TaskRecurrence.entries.forEach { rec ->
                FilterChip(
                    selected = recurrence == rec,
                    onClick = { recurrence = rec },
                    label = { Text(rec.label) },
                )
            }
        }
        // Optional project picker
        if (projects.isNotEmpty()) {
            Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                FilterChip(
                    selected = projectId == null,
                    onClick = { projectId = null },
                    label = { Text("No project") },
                )
                projects.forEach { proj ->
                    FilterChip(
                        selected = projectId == proj.id,
                        onClick = { projectId = proj.id },
                        label = { Text(proj.name) },
                    )
                }
            }
        }
        OutlinedTextField(
            value = subtasksRaw,
            onValueChange = { subtasksRaw = it },
            label = { Text("Subtasks (one per line, optional)") },
            minLines = 2,
            maxLines = 4,
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier.fillMaxWidth(),
        )
        Spacer(Modifier.height(4.dp))
        Button(
            onClick = {
                val subs = subtasksRaw.lines().map { it.trim() }.filter { it.isNotEmpty() }
                onSave(title, description, dueDate, reminderTime, priority, projectId, recurrence, subs)
            },
            enabled = title.isNotBlank(),
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier
                .fillMaxWidth()
                .height(48.dp),
        ) {
            Text("Save Task", style = MaterialTheme.typography.labelLarge)
        }
    }
}

private fun priorityColor(priority: Int): Color = when (priority) {
    1 -> Color(0xFFDC2626)
    2 -> Color(0xFFD97706)
    3 -> Color(0xFF2563EB)
    else -> Color(0xFF64748B)
}

private fun parseHexColor(raw: String?, fallback: Color): Color {
    val cleaned = raw?.trim()?.removePrefix("#") ?: return fallback
    return runCatching {
        val value = cleaned.toLong(16)
        when (cleaned.length) {
            6 -> Color((0xFF000000L or value).toInt())
            8 -> Color(value.toInt())
            else -> fallback
        }
    }.getOrDefault(fallback)
}
