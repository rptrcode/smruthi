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
    selectedView: "all", // all | today | upcoming | someday | completed
    selectedProjectId: null,
    layout: "tree", // tree | list | board
    collapsedProjectIds: new Set(),
    collapsedTaskIds: new Set(),
  };

  function filteredTasks() {
    const today = isoDate(0);
    return state.tasks.filter((t) => {
      if (state.selectedProjectId && t.project_id !== state.selectedProjectId) return false;
      if (state.selectedView === "completed") return t.is_completed;
      if (t.is_completed) return false;
      if (state.selectedView === "all") return true;
      if (state.selectedView === "today") return Boolean(t.due_date && t.due_date <= today);
      if (state.selectedView === "upcoming") return Boolean(t.due_date && t.due_date > today);
      if (state.selectedView === "someday") return !t.due_date;
      return true;
    });
  }

  function projectName(projectId) {
    return state.projects.find((p) => p.id === projectId)?.name || "";
  }

  function projectStatusLabel(status) {
    if (status === "idea") return "Idea";
    if (status === "paused") return "Paused";
    if (status === "completed") return "Done";
    return "";
  }

  async function render(container, sidebarExtra) {
    const [projects, tasks] = await Promise.all([
      tasksApi.listProjects(),
      tasksApi.listTasks({ includeCompleted: true }),
    ]);
    state.projects = projects;
    state.tasks = tasks;

    // Sidebar projects list (Sankalpa-style + Idea stage badges)
    sidebarExtra.innerHTML = `
      <div class="sidebar-section-title">
        <span>Projects &amp; Ideas</span>
        <button id="add-project-btn" class="btn btn-ghost btn-sm" title="New Project / Idea">+</button>
      </div>
      <button class="nav-item ${state.selectedProjectId === null ? "active" : ""}" data-proj-id="">
        All Projects
      </button>
      ${state.projects
        .map(
          (p) => {
            const st = projectStatusLabel(p.status);
            return `
          <button class="nav-item ${state.selectedProjectId === p.id ? "active" : ""}" data-proj-id="${escapeHtml(p.id)}">
            <span>${escapeHtml(p.name)}</span>
            <span class="row" style="gap:4px;">
              ${st ? `<span class="pill pill-muted" style="font-size:10px;">${st}</span>` : ""}
              <span class="muted">(${p.task_count})</span>
            </span>
          </button>`;
          },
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
    const activeProj = state.selectedProjectId
      ? state.projects.find((p) => p.id === state.selectedProjectId)
      : null;

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1>Tasks${activeProj ? ` · ${escapeHtml(activeProj.name)}` : ""}</h1>
          <div class="muted">${visible.length} task${visible.length === 1 ? "" : "s"}${activeProj?.description ? ` · ${escapeHtml(activeProj.description)}` : ""}</div>
        </div>
        <div class="row" style="gap:6px; flex-wrap:wrap;">
          <button class="chip ${state.layout === "tree" ? "active" : ""}" data-layout="tree">Tree</button>
          <button class="chip ${state.layout === "list" ? "active" : ""}" data-layout="list">List</button>
          <button class="chip ${state.layout === "board" ? "active" : ""}" data-layout="board">Board</button>
          <button id="new-idea-btn" class="btn">+ Project Idea</button>
          <button id="new-task-btn" class="btn btn-primary">+ Add Task</button>
        </div>
      </div>

      ${
        activeProj
          ? `
        <div class="row" style="margin-bottom:12px; gap:6px; align-items:center;">
          <span class="muted" style="font-size:12px;">Stage:</span>
          ${["idea", "active", "paused", "completed"]
            .map(
              (st) => `<button class="chip ${activeProj.status === st ? "active" : ""}" data-proj-stage="${st}">${st[0].toUpperCase() + st.slice(1)}</button>`,
            )
            .join("")}
        </div>
      `
          : ""
      }

      ${
        state.layout === "tree" || state.layout === "list"
          ? `
            <div class="row-between" style="margin-bottom:14px; flex-wrap:wrap; gap:8px;">
              <div class="row" style="gap:6px; flex-wrap:wrap;">
                ${["all", "today", "upcoming", "someday", "completed"]
                  .map(
                    (v) => `
                    <button class="chip ${state.selectedView === v ? "active" : ""}" data-view="${v}">
                      ${v[0].toUpperCase() + v.slice(1)}
                    </button>`,
                  )
                  .join("")}
              </div>
              ${
                state.layout === "tree"
                  ? `<button id="toggle-all-tree-btn" class="chip">${state.collapsedProjectIds.size > 0 ? "Expand All" : "Collapse All"}</button>`
                  : ""
              }
            </div>
            <div id="tasks-body" class="stack">
              ${state.layout === "tree" ? renderTreeContent(visible) : renderListContent(visible)}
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

    container.querySelector("#toggle-all-tree-btn")?.addEventListener("click", () => {
      if (state.collapsedProjectIds.size > 0) {
        state.collapsedProjectIds.clear();
        state.collapsedTaskIds.clear();
      } else {
        state.projects.forEach((p) => state.collapsedProjectIds.add(p.id));
        state.collapsedProjectIds.add("__inbox__");
      }
      render(container, sidebarExtra);
    });

    container.querySelectorAll("[data-toggle-project-tree]").forEach((hdr) => {
      hdr.addEventListener("click", () => {
        const key = hdr.dataset.toggleProjectTree;
        if (state.collapsedProjectIds.has(key)) state.collapsedProjectIds.delete(key);
        else state.collapsedProjectIds.add(key);
        render(container, sidebarExtra);
      });
    });

    container.querySelectorAll("[data-add-task-project]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const projId = btn.dataset.addTaskProject || null;
        openNewTaskModal(container, sidebarExtra, projId);
      });
    });

    container.querySelectorAll("[data-proj-stage]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!activeProj) return;
        await tasksApi.updateProject(activeProj.id, { status: btn.dataset.projStage });
        showToast(`Project moved to ${btn.dataset.projStage}`);
        render(container, sidebarExtra);
      });
    });

    container.querySelector("#new-idea-btn")?.addEventListener("click", () => {
      openNewProjectModal(container, sidebarExtra);
    });

    container.querySelector("#new-task-btn").addEventListener("click", () => {
      openNewTaskModal(container, sidebarExtra);
    });

    wireTaskCardEvents(container, sidebarExtra);
  }

  function renderTreeContent(visible) {
    const groups = new Map();
    const projectsToShow = state.selectedProjectId
      ? state.projects.filter((p) => p.id === state.selectedProjectId)
      : state.projects;

    // Seed project subtrees so empty projects/ideas still appear in "All" view
    if (state.selectedView === "all") {
      for (const p of projectsToShow) {
        groups.set(p.id, []);
      }
    }
    for (const t of visible) {
      const key = t.project_id || "__inbox__";
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(t);
    }

    if (groups.size === 0) {
      return `<div class="empty-card">No tasks or projects in ${escapeHtml(state.selectedView)}.</div>`;
    }

    const html = [];
    for (const [key, items] of groups.entries()) {
      const proj = key === "__inbox__" ? null : state.projects.find((p) => p.id === key);
      const heading = proj ? proj.name : "Inbox (No Project)";
      const color = proj?.color || "#94a3b8";
      const stage = proj ? projectStatusLabel(proj.status) : "";
      const isCollapsed = state.collapsedProjectIds.has(key);
      const totalSubs = items.reduce((acc, t) => acc + (t.subtasks?.length || 0), 0);

      html.push(`
        <div class="tree-project">
          <div class="tree-project-header" data-toggle-project-tree="${escapeHtml(key)}">
            <div class="row" style="gap:8px; align-items:center; flex-wrap:wrap;">
              <span style="font-size:12px; width:14px; text-align:center;">${isCollapsed ? "▸" : "▾"}</span>
              <span class="tree-dot" style="background:${escapeHtml(color)};"></span>
              <strong>${escapeHtml(heading)}</strong>
              ${stage ? `<span class="pill pill-muted" style="font-size:11px;">${stage}</span>` : ""}
              <span class="muted" style="font-size:12px;">${items.length} task${items.length === 1 ? "" : "s"}${totalSubs ? ` · ${totalSubs} subtask${totalSubs === 1 ? "" : "s"}` : ""}</span>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" data-add-task-project="${escapeHtml(proj ? proj.id : "")}" title="Add task to ${escapeHtml(heading)}">+ Task</button>
          </div>
          ${
            !isCollapsed
              ? `
            <div class="tree-children">
              ${
                items.length
                  ? items.map((t) => renderTaskRow(t, false, true)).join("")
                  : `<div class="muted" style="font-size:13px; padding:4px 0;">No tasks yet — click + Task to add one.</div>`
              }
            </div>
          `
              : ""
          }
        </div>
      `);
    }
    return html.join("");
  }

  function renderListContent(visible) {
    if (visible.length === 0) {
      return `<div class="empty-card">No tasks in ${escapeHtml(state.selectedView)}.</div>`;
    }
    return visible.map((t) => renderTaskRow(t, false, false)).join("");
  }

  function renderTaskRow(t, draggable = false, inTree = false) {
    const subs = t.subtasks || [];
    const doneSubs = subs.filter((s) => s.is_completed).length;
    const totalSubs = subs.length;
    const proj = inTree ? "" : projectName(t.project_id);
    const expanded = !state.collapsedTaskIds.has(t.id);
    return `
      <div class="task-row" data-task-id="${escapeHtml(t.id)}" ${draggable ? 'draggable="true"' : ""}>
        <button
          class="task-check p${t.priority} ${t.is_completed ? "done" : ""}"
          data-toggle-task="${escapeHtml(t.id)}"
          title="Toggle complete"
        >${t.is_completed ? "✓" : ""}</button>
        <div style="flex:1;">
          <div class="task-title ${t.is_completed ? "done" : ""}"><strong>${escapeHtml(t.title)}</strong></div>
          <div class="row" style="margin-top:4px; gap:6px; flex-wrap:wrap;">
            ${t.due_date ? `<span class="pill">${escapeHtml(t.due_date)}${t.reminder_time ? ` · ${escapeHtml(t.reminder_time)}` : ""}</span>` : `<span class="pill pill-muted">Someday</span>`}
            ${proj ? `<span class="pill pill-muted">${escapeHtml(proj)}</span>` : ""}
            ${
              totalSubs
                ? `<button type="button" class="pill pill-muted" style="cursor:pointer; border:none;" data-expand-subs="${escapeHtml(t.id)}">${expanded ? "▾" : "▸"} ${doneSubs}/${totalSubs} subtasks</button>`
                : ""
            }
            ${t.source_entry_id ? `<span class="muted">From note</span>` : ""}
          </div>
          ${
            expanded && totalSubs
              ? `
            <div class="tree-subtasks">
              ${subs
                .map(
                  (s) => `
                <label class="row" style="gap:6px; font-size:13px; cursor:pointer;" data-stop-open>
                  <input type="checkbox" ${s.is_completed ? "checked" : ""} data-inline-sub-task="${escapeHtml(t.id)}" data-inline-sub-id="${escapeHtml(s.id)}" />
                  <span style="${s.is_completed ? "text-decoration:line-through; opacity:0.6;" : ""}">${escapeHtml(s.title)}</span>
                </label>
              `,
                )
                .join("")}
            </div>
          `
              : ""
          }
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

    container.querySelectorAll("[data-expand-subs]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const tid = btn.dataset.expandSubs;
        if (state.collapsedTaskIds.has(tid)) state.collapsedTaskIds.delete(tid);
        else state.collapsedTaskIds.add(tid);
        render(container, sidebarExtra);
      });
    });

    container.querySelectorAll("[data-stop-open]").forEach((el) => {
      el.addEventListener("click", (ev) => ev.stopPropagation());
    });

    container.querySelectorAll("[data-inline-sub-id]").forEach((cb) => {
      cb.addEventListener("change", async (ev) => {
        ev.stopPropagation();
        await tasksApi.updateSubtask(cb.dataset.inlineSubTask, cb.dataset.inlineSubId, {
          is_completed: cb.checked,
        });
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
    let taskRows = [{ title: "", subtasksText: "" }];

    const renderOutlineModal = () => {
      openModal(`
        <div class="row-between" style="margin-bottom:8px;">
          <h2>New Project / Idea</h2>
          <button type="button" class="btn btn-ghost btn-sm" data-close-modal>✕</button>
        </div>
        <form id="project-outline-form" class="stack" style="gap:10px;">
          <div class="row" style="gap:8px;">
            <input name="name" id="proj-outline-name" class="input" style="flex:2;" placeholder="Project or Idea name *" required />
            <select name="status" id="proj-outline-status" class="select" style="flex:1;">
              <option value="idea" selected>Idea</option>
              <option value="active">Active</option>
              <option value="paused">Paused</option>
              <option value="completed">Completed</option>
            </select>
          </div>
          <textarea name="description" id="proj-outline-desc" class="textarea" rows="2" placeholder="Idea notes / goal (optional)"></textarea>

          <div>
            <div class="row-between" style="margin-bottom:6px;">
              <strong>Tasks &amp; Subtasks</strong>
              <button type="button" id="add-outline-task-row" class="btn btn-sm">+ Add Task Row</button>
            </div>
            <div id="outline-task-rows" class="stack" style="gap:8px; max-height:40vh; overflow-y:auto;"></div>
          </div>

          <div class="row-between" style="margin-top:6px;">
            <button type="button" class="btn btn-ghost" data-close-modal>Cancel</button>
            <button type="submit" class="btn btn-primary">Create Project &amp; Tasks</button>
          </div>
        </form>
      `);

      const rowsContainer = document.getElementById("outline-task-rows");
      const drawRows = () => {
        rowsContainer.innerHTML = taskRows
          .map(
            (row, idx) => `
          <div class="card" style="padding:10px;">
            <div class="row" style="gap:6px; margin-bottom:6px;">
              <input
                class="input"
                style="flex:1;"
                data-outline-title="${idx}"
                value="${escapeHtml(row.title)}"
                placeholder="Task ${idx + 1} title (optional)"
              />
              ${
                taskRows.length > 1
                  ? `<button type="button" class="btn btn-ghost btn-sm" data-remove-outline="${idx}">✕</button>`
                  : ""
              }
            </div>
            <textarea
              class="textarea"
              rows="2"
              data-outline-subs="${idx}"
              placeholder="Subtasks for Task ${idx + 1} (one per line, optional)"
            >${escapeHtml(row.subtasksText)}</textarea>
          </div>
        `,
          )
          .join("");

        rowsContainer.querySelectorAll("[data-outline-title]").forEach((el) => {
          el.addEventListener("input", () => {
            taskRows[Number(el.dataset.outlineTitle)].title = el.value;
          });
        });
        rowsContainer.querySelectorAll("[data-outline-subs]").forEach((el) => {
          el.addEventListener("input", () => {
            taskRows[Number(el.dataset.outlineSubs)].subtasksText = el.value;
          });
        });
        rowsContainer.querySelectorAll("[data-remove-outline]").forEach((btn) => {
          btn.addEventListener("click", () => {
            taskRows.splice(Number(btn.dataset.removeOutline), 1);
            drawRows();
          });
        });
      };

      drawRows();

      document.getElementById("add-outline-task-row")?.addEventListener("click", () => {
        taskRows.push({ title: "", subtasksText: "" });
        drawRows();
      });

      document.getElementById("project-outline-form")?.addEventListener("submit", async (ev) => {
        ev.preventDefault();
        const name = document.getElementById("proj-outline-name").value.trim();
        const status = document.getElementById("proj-outline-status").value;
        const description = document.getElementById("proj-outline-desc").value.trim();
        const tasksPayload = taskRows
          .filter((r) => r.title.trim())
          .map((r) => ({
            title: r.title.trim(),
            priority: getDefaultPriority ? getDefaultPriority() : 4,
            subtasks: r.subtasksText
              .split("\n")
              .map((s) => s.trim())
              .filter(Boolean),
          }));

        try {
          const res = await tasksApi.createProjectOutline({
            name,
            status,
            description,
            tasks: tasksPayload,
          });
          closeModal();
          state.selectedProjectId = res.project.id;
          state.selectedView = "all";
          showToast(`Created "${res.project.name}" with ${res.tasks.length} task(s)`);
          await render(container, sidebarExtra);
        } catch (err) {
          showToast(err.message || "Failed to create project");
        }
      });
    };

    renderOutlineModal();
  }

  function openNewTaskModal(container, sidebarExtra, preselectedProjectId = undefined) {
    const defPrio = getDefaultPriority ? getDefaultPriority() : 4;
    const selectedProj = preselectedProjectId !== undefined ? preselectedProjectId : state.selectedProjectId;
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
                `<option value="${escapeHtml(p.id)}" ${p.id === selectedProj ? "selected" : ""}>${escapeHtml(p.name)}</option>`,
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
