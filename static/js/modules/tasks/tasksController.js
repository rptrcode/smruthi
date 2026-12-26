import { apiFetchBlobUrl, escapeHtml, showToast } from "../../core/apiClient.js";
import { tasksApi } from "./tasksApi.js";

function isoDate(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

export function createTasksController({
  getDefaultPriority,
  onOpenSourceNote,
  openModal,
  closeModal,
}) {
  const state = {
    projects: [],
    tasks: [],
    selectedView: "today", // today | upcoming | someday | completed
    selectedProjectId: null,
    layout: "list", // list | board
  };

  function filteredTasks() {
    const today = isoDate(0);
    return state.tasks.filter((t) => {
      if (state.selectedProjectId && t.project_id !== state.selectedProjectId) return false;
      if (state.selectedView === "completed") return t.is_completed;
      if (t.is_completed) return false;
      if (state.selectedView === "today") return Boolean(t.due_date && t.due_date <= today);
      if (state.selectedView === "upcoming") return Boolean(t.due_date && t.due_date > today);
      if (state.selectedView === "someday") return !t.due_date;
      return true;
    });
  }

  function projectName(projectId) {
    return state.projects.find((p) => p.id === projectId)?.name || "";
  }

  async function render(container, sidebarExtra) {
    const [projects, tasks] = await Promise.all([
      tasksApi.listProjects(),
      tasksApi.listTasks({ includeCompleted: true }),
    ]);
    state.projects = projects;
    state.tasks = tasks;

    // Sidebar projects list (Sankalpa-style)
    sidebarExtra.innerHTML = `
      <div class="sidebar-section-title">
        <span>Projects</span>
        <button id="add-project-btn" class="btn btn-ghost btn-sm">+</button>
      </div>
      <button class="nav-item ${state.selectedProjectId === null ? "active" : ""}" data-proj-id="">
        All Projects
      </button>
      ${state.projects
        .map(
          (p) => `
          <button class="nav-item ${state.selectedProjectId === p.id ? "active" : ""}" data-proj-id="${escapeHtml(p.id)}">
            ${escapeHtml(p.name)} <span class="muted">(${p.task_count})</span>
          </button>`,
        )
        .join("")}
    `;

    sidebarExtra.querySelector("#add-project-btn").addEventListener("click", () => {
      openNewProjectModal(container, sidebarExtra);
    });
    sidebarExtra.querySelectorAll("[data-proj-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.selectedProjectId = btn.dataset.projId || null;
        render(container, sidebarExtra);
      });
    });

    const visible = filteredTasks();
    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1>Tasks${state.selectedProjectId ? ` · ${escapeHtml(projectName(state.selectedProjectId))}` : ""}</h1>
          <div class="muted">${visible.length} tasks</div>
        </div>
        <div class="row">
          <button class="chip ${state.layout === "list" ? "active" : ""}" data-layout="list">List</button>
          <button class="chip ${state.layout === "board" ? "active" : ""}" data-layout="board">Board</button>
          <button id="new-task-btn" class="btn btn-primary">+ Add Task</button>
        </div>
      </div>

      ${
        state.layout === "list"
          ? `
            <div class="row" style="margin-bottom:14px;">
              ${["today", "upcoming", "someday", "completed"]
                .map(
                  (v) => `
                  <button class="chip ${state.selectedView === v ? "active" : ""}" data-view="${v}">
                    ${v[0].toUpperCase() + v.slice(1)}
                  </button>`,
                )
                .join("")}
            </div>
            <div id="tasks-body" class="stack">
              ${
                visible.length === 0
                  ? `<div class="empty-card">No tasks in ${escapeHtml(state.selectedView)}.</div>`
                  : visible.map((t) => renderTaskRow(t)).join("")
              }
            </div>
          `
          : renderBoardView()
      }
    `;

    container.querySelectorAll("[data-layout]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.layout = btn.dataset.layout;
        render(container, sidebarExtra);
      });
    });

    container.querySelectorAll("[data-view]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.selectedView = btn.dataset.view;
        render(container, sidebarExtra);
      });
    });

    container.querySelector("#new-task-btn").addEventListener("click", () => {
      openNewTaskModal(container, sidebarExtra);
    });

    wireTaskCardEvents(container, sidebarExtra);
  }

  function renderTaskRow(t, draggable = false) {
    const doneSubs = (t.subtasks || []).filter((s) => s.is_completed).length;
    const totalSubs = (t.subtasks || []).length;
    const proj = projectName(t.project_id);
    return `
      <div class="task-row" data-task-id="${escapeHtml(t.id)}" ${draggable ? 'draggable="true"' : ""}>
        <button
          class="task-check p${t.priority} ${t.is_completed ? "done" : ""}"
          data-toggle-task="${escapeHtml(t.id)}"
          title="Toggle complete"
        >${t.is_completed ? "✓" : ""}</button>
        <div style="flex:1;">
          <div class="task-title ${t.is_completed ? "done" : ""}"><strong>${escapeHtml(t.title)}</strong></div>
          <div class="row" style="margin-top:4px;">
            ${t.due_date ? `<span class="pill">${escapeHtml(t.due_date)}${t.reminder_time ? ` · ${escapeHtml(t.reminder_time)}` : ""}</span>` : `<span class="pill pill-muted">Someday</span>`}
            ${proj ? `<span class="pill pill-muted">${escapeHtml(proj)}</span>` : ""}
            ${totalSubs ? `<span class="muted">${doneSubs}/${totalSubs} subtasks</span>` : ""}
            ${t.source_entry_id ? `<span class="muted">From note</span>` : ""}
          </div>
        </div>
      </div>
    `;
  }

  function renderBoardView() {
    const today = isoDate(0);
    const columns = [
      { key: "overdue", label: "Overdue", dropDate: today, items: [] },
      { key: today, label: `Today (${today})`, dropDate: today, items: [] },
      { key: isoDate(1), label: `Tomorrow (${isoDate(1)})`, dropDate: isoDate(1), items: [] },
      { key: isoDate(2), label: isoDate(2), dropDate: isoDate(2), items: [] },
      { key: isoDate(3), label: isoDate(3), dropDate: isoDate(3), items: [] },
      { key: "someday", label: "Someday", dropDate: "", items: [] },
    ];
    const activeTasks = state.tasks.filter(
      (t) => !t.is_completed && (!state.selectedProjectId || t.project_id === state.selectedProjectId),
    );
    for (const t of activeTasks) {
      if (!t.due_date) {
        columns[columns.length - 1].items.push(t);
      } else if (t.due_date < today) {
        columns[0].items.push(t);
      } else {
        const col = columns.find((c) => c.key === t.due_date);
        if (col) col.items.push(t);
        else columns[columns.length - 2].items.push(t);
      }
    }
    return `
      <div class="board-columns">
        ${columns
          .map(
            (col) => `
            <div class="board-col" data-drop-date="${escapeHtml(col.dropDate)}">
              <div class="board-col-header">
                <span>${escapeHtml(col.label)}</span>
                <span class="muted">${col.items.length}</span>
              </div>
              ${col.items.map((t) => renderTaskRow(t, true)).join("") || `<div class="muted">Drop task here</div>`}
            </div>`,
          )
          .join("")}
      </div>
    `;
  }

  function wireTaskCardEvents(container, sidebarExtra) {
    container.querySelectorAll("[data-toggle-task]").forEach((btn) => {
      btn.addEventListener("click", async (ev) => {
        ev.stopPropagation();
        const res = await tasksApi.toggleTask(btn.dataset.toggleTask);
        showToast(res.recurring_advanced ? `Rescheduled to ${res.task.due_date}` : "Task updated");
        render(container, sidebarExtra);
      });
    });

    container.querySelectorAll("[data-task-id]").forEach((row) => {
      row.addEventListener("click", () => {
        const task = state.tasks.find((t) => t.id === row.dataset.taskId);
        if (task) openTaskDetailModal(task, container, sidebarExtra);
      });
      row.addEventListener("dragstart", (ev) => {
        ev.dataTransfer.setData("text/plain", row.dataset.taskId);
      });
    });

    container.querySelectorAll("[data-drop-date]").forEach((col) => {
      col.addEventListener("dragover", (ev) => {
        ev.preventDefault();
        col.classList.add("drag-over");
      });
      col.addEventListener("dragleave", () => col.classList.remove("drag-over"));
      col.addEventListener("drop", async (ev) => {
        ev.preventDefault();
        col.classList.remove("drag-over");
        const taskId = ev.dataTransfer.getData("text/plain");
        const dropDate = col.dataset.dropDate;
        if (!taskId) return;
        await tasksApi.moveTask(
          taskId,
          dropDate ? { due_date: dropDate } : { clear_due_date: true },
        );
        showToast(dropDate ? `Moved to ${dropDate}` : "Moved to Someday");
        render(container, sidebarExtra);
      });
    });
  }

  function openNewProjectModal(container, sidebarExtra) {
    openModal(`
      <h2>New Project</h2>
      <form id="project-form" class="stack">
        <input name="name" class="input" placeholder="Project name" required />
        <div class="row-between">
          <button type="button" class="btn btn-ghost" data-close-modal>Cancel</button>
          <button type="submit" class="btn btn-primary">Create</button>
        </div>
      </form>
    `);
    document.getElementById("project-form").addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      await tasksApi.createProject({ name: fd.get("name") });
      closeModal();
      showToast("Project created");
      render(container, sidebarExtra);
    });
  }

  function openNewTaskModal(container, sidebarExtra) {
    const defPrio = getDefaultPriority ? getDefaultPriority() : 4;
    openModal(`
      <h2>New Task</h2>
      <form id="task-form" class="stack">
        <input name="title" class="input" placeholder="Task title" required />
        <textarea name="description" class="textarea" placeholder="Description (optional)"></textarea>
        <div class="row">
          <input name="due_date" type="date" class="input" style="flex:1;" value="${isoDate(0)}" />
          <input name="reminder_time" type="time" class="input" style="width:130px;" title="Reminder time (optional)" />
          <select name="priority" class="select" style="width:95px;">
            ${[1, 2, 3, 4].map((p) => `<option value="${p}" ${p === defPrio ? "selected" : ""}>P${p}</option>`).join("")}
          </select>
          <select name="recurrence" class="select" style="width:120px;">
            <option value="none">No repeat</option>
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
          </select>
        </div>
        <select name="project_id" class="select">
          <option value="">No project (Inbox)</option>
          ${state.projects
            .map(
              (p) =>
                `<option value="${escapeHtml(p.id)}" ${p.id === state.selectedProjectId ? "selected" : ""}>${escapeHtml(p.name)}</option>`,
            )
            .join("")}
        </select>
        <textarea name="subtasks" class="textarea" placeholder="Subtasks (one per line, optional)"></textarea>
        <div class="row-between">
          <button type="button" class="btn btn-ghost" data-close-modal>Cancel</button>
          <button type="submit" class="btn btn-primary">Save Task</button>
        </div>
      </form>
    `);
    document.getElementById("task-form").addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      const subtasks = String(fd.get("subtasks") || "")
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);
      await tasksApi.createTask({
        title: fd.get("title"),
        description: fd.get("description") || "",
        due_date: fd.get("due_date") || null,
        reminder_time: fd.get("reminder_time") || null,
        priority: Number(fd.get("priority") || 4),
        project_id: fd.get("project_id") || null,
        recurrence: fd.get("recurrence") || "none",
        subtasks,
      });
      closeModal();
      showToast("Task created");
      render(container, sidebarExtra);
    });
  }

  async function openTaskDetailModal(task, container, sidebarExtra) {
    const attachments = await tasksApi.listAttachments(task.id);
    openModal(`
      <div class="stack">
        <div class="row-between">
          <span class="pill">P${task.priority} · ${escapeHtml(task.due_date || "Someday")}${task.reminder_time ? ` · ${escapeHtml(task.reminder_time)}` : ""}</span>
          <button class="btn btn-ghost btn-sm" data-close-modal>Close</button>
        </div>
        <h2 style="margin:0;">${escapeHtml(task.title)}</h2>
        ${task.description ? `<div class="muted" style="white-space:pre-wrap;">${escapeHtml(task.description)}</div>` : ""}
        <div class="row" style="align-items:center;">
          <span class="muted">Reminder:</span>
          <input id="task-reminder-input" type="time" class="input" style="width:130px;" value="${escapeHtml(task.reminder_time || "")}" />
          <button id="save-reminder-btn" class="btn btn-sm">Save Time</button>
          ${task.reminder_time ? `<button id="clear-reminder-btn" class="btn btn-ghost btn-sm">Clear</button>` : ""}
        </div>
        ${
          task.source_entry_id
            ? `<div><button id="open-source-note-btn" class="btn btn-sm">Open Source Journal Note</button></div>`
            : ""
        }
        <div>
          <strong>Subtasks (${(task.subtasks || []).filter((s) => s.is_completed).length}/${(task.subtasks || []).length})</strong>
          <div class="stack" style="margin-top:8px;">
            ${(task.subtasks || [])
              .map(
                (s) => `
                <div class="row-between">
                  <label class="row" style="cursor:pointer;">
                    <input type="checkbox" data-sub-toggle="${escapeHtml(s.id)}" ${s.is_completed ? "checked" : ""} />
                    <span class="${s.is_completed ? "task-title done" : ""}">${escapeHtml(s.title)}</span>
                  </label>
                  <button class="btn btn-ghost btn-sm" data-sub-del="${escapeHtml(s.id)}">×</button>
                </div>`,
              )
              .join("")}
          </div>
          <form id="add-sub-form" class="row" style="margin-top:8px;">
            <input name="title" class="input" style="flex:1;" placeholder="Add subtask..." required />
            <button type="submit" class="btn btn-primary btn-sm">Add</button>
          </form>
        </div>
        <div>
          <div class="row-between">
            <strong>Photos (${attachments.length})</strong>
            <label class="btn btn-sm" style="cursor:pointer;">
              + Upload Photo
              <input id="task-photo-input" type="file" accept="image/*" class="hidden" />
            </label>
          </div>
          <div id="task-photos" class="photo-strip"></div>
        </div>
        <div class="row-between" style="border-top:1px solid var(--border); padding-top:12px;">
          <button id="delete-task-btn" class="btn btn-danger btn-sm">Delete Task</button>
          <button id="toggle-task-modal-btn" class="btn btn-primary">${task.is_completed ? "Reopen" : "Complete"}</button>
        </div>
      </div>
    `);

    const strip = document.getElementById("task-photos");
    for (const att of attachments) {
      const url = await apiFetchBlobUrl(att.file_url);
      if (url) {
        const img = document.createElement("img");
        img.src = url;
        img.alt = att.original_filename;
        img.className = "photo-thumb";
        strip.appendChild(img);
      }
    }

    const reloadModal = async () => {
      await render(container, sidebarExtra);
      const fresh = state.tasks.find((t) => t.id === task.id);
      if (fresh) openTaskDetailModal(fresh, container, sidebarExtra);
    };

    document.getElementById("save-reminder-btn")?.addEventListener("click", async () => {
      const val = document.getElementById("task-reminder-input")?.value || "";
      await tasksApi.updateTask(task.id, val ? { reminder_time: val } : { clear_reminder_time: true });
      showToast(val ? `Reminder set for ${val}` : "Reminder cleared");
      reloadModal();
    });

    document.getElementById("clear-reminder-btn")?.addEventListener("click", async () => {
      await tasksApi.updateTask(task.id, { clear_reminder_time: true });
      showToast("Reminder cleared");
      reloadModal();
    });

    document.getElementById("open-source-note-btn")?.addEventListener("click", () => {
      closeModal();
      onOpenSourceNote(task.source_entry_id);
    });

    document.querySelectorAll("[data-sub-toggle]").forEach((cb) => {
      cb.addEventListener("change", async () => {
        await tasksApi.updateSubtask(task.id, cb.dataset.subToggle, { is_completed: cb.checked });
        reloadModal();
      });
    });

    document.querySelectorAll("[data-sub-del]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await tasksApi.deleteSubtask(task.id, btn.dataset.subDel);
        reloadModal();
      });
    });

    document.getElementById("add-sub-form").addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      await tasksApi.addSubtask(task.id, fd.get("title"));
      reloadModal();
    });

    document.getElementById("task-photo-input").addEventListener("change", async (ev) => {
      const file = ev.target.files?.[0];
      if (!file) return;
      await tasksApi.uploadPhoto(task.id, file);
      showToast("Photo uploaded");
      reloadModal();
    });

    document.getElementById("toggle-task-modal-btn").addEventListener("click", async () => {
      await tasksApi.toggleTask(task.id);
      closeModal();
      render(container, sidebarExtra);
    });

    document.getElementById("delete-task-btn").addEventListener("click", async () => {
      await tasksApi.deleteTask(task.id);
      closeModal();
      showToast("Task deleted");
      render(container, sidebarExtra);
    });
  }

  return {
    render,
    openTaskById: async (taskId, container, sidebarExtra) => {
      await render(container, sidebarExtra);
      const found = state.tasks.find((t) => t.id === taskId);
      if (found) await openTaskDetailModal(found, container, sidebarExtra);
    },
    createFromJournalEntry: async (entry, container, sidebarExtra) => {
      await tasksApi.createTask({
        title: entry.title || "Follow up on journal note",
        description: "",
        due_date: isoDate(0),
        priority: getDefaultPriority ? getDefaultPriority() : 4,
        source_entry_id: entry.id,
      });
      showToast("Linked task created");
      await render(container, sidebarExtra);
    },
    createFromRecord: async (record, container, sidebarExtra) => {
      await tasksApi.createTask({
        title: `${record.title}${record.expiry_or_next_date ? ` (${record.expiry_or_next_date})` : ""}`,
        description: record.location_or_storage ? `Location: ${record.location_or_storage}` : "",
        due_date: record.expiry_or_next_date || isoDate(0),
        priority: getDefaultPriority ? getDefaultPriority() : 4,
      });
      showToast("Reminder task created");
      await render(container, sidebarExtra);
    },
    createFromBook: async (book, container, sidebarExtra) => {
      await tasksApi.createTask({
        title: `Read: ${book.title}`,
        description: book.author ? `Author: ${book.author}` : "",
        due_date: isoDate(0),
        priority: getDefaultPriority ? getDefaultPriority() : 4,
      });
      showToast("Reading task created");
      await render(container, sidebarExtra);
    },
  };
}
