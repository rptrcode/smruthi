import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Bell,
  Calendar,
  CalendarClock,
  CalendarPlus,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Clock,
  FolderKanban,
  Layers,
  Lightbulb,
  Link2,
  Plus,
  Repeat,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import { FanOutControls, TopBarAction, useFanOut } from "../../components/FanOutContext";
import { IconTile } from "../../components/IconTile";
import { apiDelete, apiGet, apiPost, apiPut } from "../../lib/apiClient";
import { useI18n } from "../../lib/i18n";
import { downloadIcsEvent } from "../../lib/icsExport";
import type { ProjectStatus, RecurrenceType, TaskItem, TaskProject } from "../../types/api";

export interface TaskPrefill {
  title: string;
  description?: string;
  due_date?: string | null;
  source_entry_id?: string | null;
}

interface TasksViewProps {
  defaultPriority: number;
  prefillTask?: TaskPrefill | null;
  onClearPrefill?: () => void;
  openTaskId?: string | null;
  onClearOpenTaskId?: () => void;
  onOpenSourceNote?: (entryId: string) => void;
  showToast: (msg: string) => void;
}

type FilterView = "all" | "today" | "upcoming" | "someday" | "overdue" | "completed";
type LayoutMode = "tree" | "board";

const PRIORITY_META: Record<number, { label: string; ring: string; badge: string }> = {
  1: { label: "P1", ring: "border-rose-500 text-rose-500", badge: "bg-rose-500/15 text-rose-600 dark:text-rose-400" },
  2: { label: "P2", ring: "border-amber-500 text-amber-500", badge: "bg-amber-500/15 text-amber-600 dark:text-amber-400" },
  3: { label: "P3", ring: "border-sky-500 text-sky-500", badge: "bg-sky-500/15 text-sky-600 dark:text-sky-400" },
  4: { label: "P4", ring: "border-[var(--border-strong)] text-[var(--text-muted)]", badge: "bg-[var(--bg-subtle)] text-[var(--text-muted)]" },
};

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function TasksView({
  defaultPriority,
  prefillTask,
  onClearPrefill,
  openTaskId,
  onClearOpenTaskId,
  onOpenSourceNote,
  showToast,
}: TasksViewProps) {
  const { t } = useI18n();
  const { closeFanOut } = useFanOut();
  const [projects, setProjects] = useState<TaskProject[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterView, setFilterView] = useState<FilterView>("all");
  const [selectedProjectId, setSelectedProjectId] = useState<string>("all");
  const layoutMode = "tree" as LayoutMode;
  const [collapsedProjects, setCollapsedProjects] = useState<Record<string, boolean>>({});
  const [expandedTasks, setExpandedTasks] = useState<Record<string, boolean>>({});
  const [subtaskDrafts, setSubtaskDrafts] = useState<Record<string, string>>({});

  // Modals
  const [showNewTask, setShowNewTask] = useState(false);
  const [showOutlineModal, setShowOutlineModal] = useState(false);

  // Task form state
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDesc, setTaskDesc] = useState("");
  const [taskDue, setTaskDue] = useState("");
  const [taskReminder, setTaskReminder] = useState("");
  const [taskPriority, setTaskPriority] = useState(defaultPriority || 4);
  const [taskProjectId, setTaskProjectId] = useState("");
  const [taskRecurrence, setTaskRecurrence] = useState<RecurrenceType>("none");
  const [taskSourceEntryId, setTaskSourceEntryId] = useState<string | null>(null);
  const [taskSubtasksRaw, setTaskSubtasksRaw] = useState("");

  // Outline form state
  const [outlineName, setOutlineName] = useState("");
  const [outlineStatus, setOutlineStatus] = useState<ProjectStatus>("idea");
  const [outlineDesc, setOutlineDesc] = useState("");
  const [outlineColor, setOutlineColor] = useState("#6366f1");
  const [outlineLines, setOutlineLines] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [pList, tList] = await Promise.all([
        apiGet<TaskProject[]>("/api/task-projects"),
        apiGet<TaskItem[]>("/api/tasks?include_completed=true"),
      ]);
      setProjects(pList);
      setTasks(tList);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load tasks");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!prefillTask) return;
    setTaskTitle(prefillTask.title);
    setTaskDesc(prefillTask.description || "");
    setTaskDue(prefillTask.due_date || "");
    setTaskSourceEntryId(prefillTask.source_entry_id || null);
    setTaskPriority(defaultPriority || 4);
    setShowNewTask(true);
    onClearPrefill?.();
  }, [prefillTask, defaultPriority, onClearPrefill]);

  useEffect(() => {
    if (!openTaskId) return;
    setExpandedTasks((prev) => ({ ...prev, [openTaskId]: true }));
    onClearOpenTaskId?.();
  }, [openTaskId, onClearOpenTaskId]);

  const today = todayIso();

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (selectedProjectId !== "all") {
        if (selectedProjectId === "inbox" && t.project_id) return false;
        if (selectedProjectId !== "inbox" && t.project_id !== selectedProjectId) return false;
      }
      if (filterView === "completed") return t.is_completed;
      if (t.is_completed) return false;
      if (filterView === "today") return t.due_date === today;
      if (filterView === "overdue") return Boolean(t.due_date && t.due_date < today);
      if (filterView === "upcoming") return Boolean(t.due_date && t.due_date > today);
      if (filterView === "someday") return !t.due_date;
      return true;
    });
  }, [tasks, filterView, selectedProjectId, today]);

  const counts = useMemo(() => {
    const active = tasks.filter((t) => !t.is_completed);
    return {
      all: active.length,
      today: active.filter((t) => t.due_date === today).length,
      upcoming: active.filter((t) => t.due_date && t.due_date > today).length,
      someday: active.filter((t) => !t.due_date).length,
      overdue: active.filter((t) => t.due_date && t.due_date < today).length,
      completed: tasks.filter((t) => t.is_completed).length,
    };
  }, [tasks, today]);

  async function handleToggleTask(task: TaskItem) {
    try {
      await apiPost(`/api/tasks/${encodeURIComponent(task.id)}/toggle`, { force_complete: false });
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Toggle failed");
    }
  }

  async function handleDeleteTask(task: TaskItem) {
    if (!window.confirm(t("tasks_delete_confirm").replace("{title}", task.title))) return;
    try {
      await apiDelete(`/api/tasks/${encodeURIComponent(task.id)}`);
      setTasks((prev) => prev.filter((t) => t.id !== task.id));
      showToast(t("tasks_deleted"));
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Delete failed");
    }
  }

  async function handleAddSubtask(taskId: string) {
    const title = (subtaskDrafts[taskId] || "").trim();
    if (!title) return;
    try {
      await apiPost(`/api/tasks/${encodeURIComponent(taskId)}/subtasks`, { title });
      setSubtaskDrafts((prev) => ({ ...prev, [taskId]: "" }));
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to add subtask");
    }
  }

  async function handleToggleSubtask(taskId: string, subtaskId: string, isCompleted: boolean) {
    try {
      await apiPut(`/api/tasks/${encodeURIComponent(taskId)}/subtasks/${encodeURIComponent(subtaskId)}`, {
        is_completed: !isCompleted,
      });
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Subtask update failed");
    }
  }

  async function handleCreateTask(ev: FormEvent) {
    ev.preventDefault();
    if (!taskTitle.trim()) return;
    const subtasks = taskSubtasksRaw
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    try {
      await apiPost("/api/tasks", {
        title: taskTitle.trim(),
        description: taskDesc.trim(),
        due_date: taskDue || null,
        reminder_time: taskReminder || null,
        priority: taskPriority,
        project_id: taskProjectId || null,
        source_entry_id: taskSourceEntryId,
        recurrence: taskRecurrence,
        subtasks,
      });
      setTaskTitle("");
      setTaskDesc("");
      setTaskDue("");
      setTaskReminder("");
      setTaskSourceEntryId(null);
      setTaskSubtasksRaw("");
      setShowNewTask(false);
      showToast(t("tasks_created"));
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to create task");
    }
  }

  async function handleCreateOutline(ev: FormEvent) {
    ev.preventDefault();
    if (!outlineName.trim()) return;
    const parsedTasks: { title: string; priority: number; subtasks: string[] }[] = [];
    for (const rawLine of outlineLines.split("\n")) {
      const trimmed = rawLine.trim();
      if (!trimmed) continue;
      if ((rawLine.startsWith("  ") || rawLine.startsWith("\t") || trimmed.startsWith("- ")) && parsedTasks.length > 0) {
        parsedTasks[parsedTasks.length - 1].subtasks.push(trimmed.replace(/^[-*]\s*/, ""));
      } else {
        parsedTasks.push({ title: trimmed.replace(/^[-*]\s*/, ""), priority: defaultPriority || 4, subtasks: [] });
      }
    }
    try {
      await apiPost("/api/task-projects/outline", {
        name: outlineName.trim(),
        color: outlineColor,
        status: outlineStatus,
        description: outlineDesc.trim(),
        tasks: parsedTasks,
      });
      setOutlineName("");
      setOutlineDesc("");
      setOutlineLines("");
      setShowOutlineModal(false);
      showToast(t("tasks_outline_created"));
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Outline creation failed");
    }
  }

  function renderTaskRow(task: TaskItem) {
    const pMeta = PRIORITY_META[task.priority] || PRIORITY_META[4];
    const doneSub = task.subtasks.filter((s) => s.is_completed).length;
    const expanded = Boolean(expandedTasks[task.id]);
    const isOverdue = Boolean(!task.is_completed && task.due_date && task.due_date < today);

    return (
      <div
        key={task.id}
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 transition hover:border-[var(--border-strong)]"
      >
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={() => handleToggleTask(task)}
            aria-label={`Toggle ${task.title}`}
            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition ${
              task.is_completed ? "border-emerald-500 bg-emerald-500 text-white" : pMeta.ring
            }`}
          >
            {task.is_completed && <Check className="h-3 w-3 stroke-[3]" />}
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setExpandedTasks((prev) => ({ ...prev, [task.id]: !prev[task.id] }))}
                className={`text-left text-sm font-semibold ${task.is_completed ? "line-through opacity-60" : ""}`}
              >
                {task.title}
              </button>
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${pMeta.badge}`}>{pMeta.label}</span>
              {task.subtasks.length > 0 && (
                <span className="rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                  {doneSub}/{task.subtasks.length}
                </span>
              )}
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-2.5 text-xs text-[var(--text-muted)]">
              {task.due_date && (
                <span className={`inline-flex items-center gap-1 ${isOverdue ? "font-semibold text-rose-500" : ""}`}>
                  <Calendar className="h-3 w-3" />
                  {task.due_date}
                </span>
              )}
              {task.reminder_time && (
                <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                  <Bell className="h-3 w-3" />
                  {task.reminder_time}
                </span>
              )}
              {task.recurrence !== "none" && (
                <span className="inline-flex items-center gap-1">
                  <Repeat className="h-3 w-3" />
                  {task.recurrence}
                </span>
              )}
              {task.source_entry_id && onOpenSourceNote && (
                <button
                  type="button"
                  onClick={() => onOpenSourceNote(task.source_entry_id!)}
                  className="inline-flex items-center gap-1 font-medium text-[var(--accent-primary)] hover:underline"
                >
                  <Link2 className="h-3 w-3" />
                  Source Journal note
                </button>
              )}
            </div>

            {expanded && (
              <div className="mt-3 space-y-2.5 border-t border-[var(--border-subtle)] pt-3">
                {task.description && (
                  <p className="whitespace-pre-wrap text-xs text-[var(--text-secondary)]">{task.description}</p>
                )}
                <div className="space-y-1.5">
                  {task.subtasks.map((sub) => (
                    <label key={sub.id} className="flex cursor-pointer items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={sub.is_completed}
                        onChange={() => handleToggleSubtask(task.id, sub.id, sub.is_completed)}
                        className="h-3.5 w-3.5 accent-[var(--accent-primary)]"
                      />
                      <span className={sub.is_completed ? "line-through text-[var(--text-muted)]" : ""}>{sub.title}</span>
                    </label>
                  ))}
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={subtaskDrafts[task.id] || ""}
                    onChange={(e) => setSubtaskDrafts((prev) => ({ ...prev, [task.id]: e.target.value }))}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void handleAddSubtask(task.id);
                      }
                    }}
                    placeholder={t("tasks_subtask_placeholder")}
                    className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleAddSubtask(task.id)}
                    className="rounded-xl bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs font-semibold hover:bg-[var(--accent-soft)]"
                  >
                    + Add
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1">
            {task.due_date && (
              <button
                type="button"
                onClick={() => {
                  downloadIcsEvent({
                    uid: `task-${task.id}`,
                    title: task.title,
                    description: task.description,
                    date: task.due_date!,
                    time: task.reminder_time,
                  });
                  showToast(t("tasks_calendar_invite_downloaded"));
                }}
                title={t("tasks_add_calendar")}
                aria-label={t("tasks_add_calendar")}
                className="rounded-xl p-1.5 text-[var(--text-muted)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-primary)]"
              >
                <CalendarPlus className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => handleDeleteTask(task)}
              aria-label={t("tasks_delete")}
              className="rounded-xl p-1.5 text-[var(--text-muted)] hover:bg-red-500/10 hover:text-red-500"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Group by project for tree view
  const groupedByProject = useMemo(() => {
    const groups: { id: string; name: string; color: string; status?: ProjectStatus; items: TaskItem[] }[] = [];
    const inboxItems = filteredTasks.filter((t) => !t.project_id);
    if (inboxItems.length > 0) {
      groups.push({ id: "inbox", name: "Inbox / General", color: "#64748b", items: inboxItems });
    }
    for (const proj of projects) {
      const items = filteredTasks.filter((t) => t.project_id === proj.id);
      if (items.length > 0 || selectedProjectId === proj.id) {
        groups.push({ id: proj.id, name: proj.name, color: proj.color, status: proj.status, items });
      }
    }
    return groups;
  }, [filteredTasks, projects, selectedProjectId]);

  return (
    <div className="space-y-5">
      <TopBarAction>
        <IconTile
          icon={Plus}
          label={t("tasks_new")}
          tone="accent"
          showLabel={false}
          className="!h-10 !w-10"
          onClick={() => {
            closeFanOut();
            setShowNewTask(true);
          }}
        />
      </TopBarAction>

      <FanOutControls>
        <div className="space-y-3">
          <div className="grid grid-cols-4 gap-2 sm:flex sm:flex-wrap sm:justify-center sm:gap-2.5">
            {(
              [
                { id: "all", icon: Layers, label: t("tasks_filter_all"), count: counts.all },
                { id: "today", icon: Sun, label: t("tasks_filter_today"), count: counts.today },
                { id: "overdue", icon: AlertCircle, label: t("tasks_filter_overdue"), count: counts.overdue, tone: "warm" as const },
                { id: "upcoming", icon: CalendarClock, label: t("tasks_filter_upcoming"), count: counts.upcoming },
                { id: "someday", icon: Clock, label: t("tasks_filter_someday"), count: counts.someday },
                { id: "completed", icon: CheckCircle2, label: t("tasks_filter_done"), count: counts.completed },
              ] as const
            ).map((f) => (
              <IconTile
                key={f.id}
                icon={f.icon}
                label={f.label}
                tone={"tone" in f ? f.tone : "default"}
                active={filterView === f.id}
                badge={f.count}
                onClick={() => {
                  setFilterView(f.id);
                  closeFanOut();
                }}
              />
            ))}
            <IconTile
              icon={Lightbulb}
              label={t("tasks_new_project")}
              tone="warm"
              onClick={() => {
                closeFanOut();
                setShowOutlineModal(true);
              }}
            />
          </div>

          {projects.length > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-1.5 border-t border-[var(--border-subtle)] pt-2.5">
              <FolderKanban className="mr-1 h-4 w-4 shrink-0 text-[var(--text-muted)]" />
              <button
                type="button"
                onClick={() => {
                  setSelectedProjectId("all");
                  closeFanOut();
                }}
                className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                  selectedProjectId === "all" ? "bg-[var(--accent-soft)] text-[var(--accent-primary)]" : "text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
                }`}
              >
                {t("tasks_all_projects")}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedProjectId("inbox");
                  closeFanOut();
                }}
                className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                  selectedProjectId === "inbox" ? "bg-[var(--accent-soft)] text-[var(--accent-primary)]" : "text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
                }`}
              >
                {t("tasks_inbox")}
              </button>
              {projects.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setSelectedProjectId(p.id);
                    closeFanOut();
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
                    selectedProjectId === p.id
                      ? "bg-[var(--accent-soft)] font-semibold text-[var(--accent-primary)]"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                  }`}
                >
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p.color }} />
                  <span>{p.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </FanOutControls>

      {/* Body */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="surface-card h-20 animate-pulse rounded-3xl" />
          ))}
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="surface-card flex flex-col items-center justify-center rounded-3xl px-6 py-16 text-center">
          <CheckSquare className="h-10 w-10 text-sky-400" />
          <h2 className="mt-3 text-lg font-semibold">{t("tasks_empty_title_local")}</h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">{t("tasks_empty_desc")}</p>
        </div>
      ) : layoutMode === "board" ? (
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { title: t("tasks_overdue_today"), items: filteredTasks.filter((t) => t.due_date && t.due_date <= today) },
            { title: t("tasks_upcoming"), items: filteredTasks.filter((t) => t.due_date && t.due_date > today) },
            { title: t("tasks_someday"), items: filteredTasks.filter((t) => !t.due_date) },
          ].map((col) => (
            <div key={col.title} className="surface-card rounded-3xl p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold">{col.title}</h3>
                <span className="rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 text-xs font-semibold text-[var(--text-muted)]">
                  {col.items.length}
                </span>
              </div>
              <div className="space-y-2.5">
                {col.items.map(renderTaskRow)}
                {col.items.length === 0 && (
                  <p className="py-6 text-center text-xs text-[var(--text-muted)]">{t("tasks_nothing_here")}</p>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {groupedByProject.map((group) => {
            const collapsed = Boolean(collapsedProjects[group.id]);
            return (
              <section key={group.id} className="surface-card rounded-3xl p-4 sm:p-5">
                <button
                  type="button"
                  onClick={() => setCollapsedProjects((prev) => ({ ...prev, [group.id]: !prev[group.id] }))}
                  className="flex w-full items-center justify-between text-left"
                >
                  <div className="flex items-center gap-2.5">
                    {collapsed ? <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" /> : <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" />}
                    <span className="h-3 w-3 rounded-full" style={{ backgroundColor: group.color }} />
                    <h2 className="text-base font-bold">{group.name}</h2>
                    {group.status && (
                      <span className="rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        {group.status}
                      </span>
                    )}
                  </div>
                  <span className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-0.5 text-xs font-semibold text-[var(--text-muted)]">
                    {group.items.length}
                  </span>
                </button>
                {!collapsed && <div className="mt-3 space-y-2.5">{group.items.map(renderTaskRow)}</div>}
              </section>
            );
          })}
        </div>
      )}

      {/* New Task Modal */}
      {showNewTask && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/65 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setShowNewTask(false)}
        >
          <div
            className="surface-card w-full max-w-lg rounded-t-3xl p-6 shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold">{t("tasks_new_task_title")}</h2>
              <button type="button" onClick={() => setShowNewTask(false)} className="rounded-xl p-1.5 hover:bg-[var(--bg-subtle)]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateTask} className="space-y-3.5">
              <input
                type="text"
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder={t("tasks_title_placeholder")}
                required
                autoFocus
                className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 py-2.5 text-sm font-semibold outline-none focus:border-[var(--accent-primary)]"
              />
              <textarea
                rows={2}
                value={taskDesc}
                onChange={(e) => setTaskDesc(e.target.value)}
                placeholder={t("tasks_notes_placeholder")}
                className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 py-2 text-sm outline-none"
              />
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1 text-xs">
                  <span className="font-semibold text-[var(--text-muted)]">{t("tasks_due_date")}</span>
                  <input
                    type="date"
                    value={taskDue}
                    onChange={(e) => setTaskDue(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2 text-sm"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="font-semibold text-[var(--text-muted)]">{t("tasks_reminder")}</span>
                  <input
                    type="time"
                    value={taskReminder}
                    onChange={(e) => setTaskReminder(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2 text-sm"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="font-semibold text-[var(--text-muted)]">{t("tasks_project")}</span>
                  <select
                    value={taskProjectId}
                    onChange={(e) => setTaskProjectId(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2 text-sm"
                  >
                    <option value="">{t("tasks_inbox")}</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-xs">
                  <span className="font-semibold text-[var(--text-muted)]">{t("tasks_priority")}</span>
                  <select
                    value={taskPriority}
                    onChange={(e) => setTaskPriority(Number(e.target.value))}
                    className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2 text-sm"
                  >
                    <option value={1}>{t("tasks_priority_urgent")}</option>
                    <option value={2}>{t("tasks_priority_high")}</option>
                    <option value={3}>{t("tasks_priority_medium")}</option>
                    <option value={4}>{t("tasks_priority_normal")}</option>
                  </select>
                </label>
              </div>
              <label className="block space-y-1 text-xs">
                <span className="font-semibold text-[var(--text-muted)]">{t("tasks_recurrence")}</span>
                <select
                  value={taskRecurrence}
                  onChange={(e) => setTaskRecurrence(e.target.value as RecurrenceType)}
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2 text-sm"
                >
                  <option value="none">{t("tasks_recurrence_none")}</option>
                  <option value="daily">{t("tasks_recurrence_daily")}</option>
                  <option value="weekly">{t("tasks_recurrence_weekly")}</option>
                  <option value="monthly">{t("tasks_recurrence_monthly")}</option>
                </select>
              </label>
              <textarea
                rows={3}
                value={taskSubtasksRaw}
                onChange={(e) => setTaskSubtasksRaw(e.target.value)}
                placeholder={t("tasks_subtasks_placeholder")}
                className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 py-2 text-xs outline-none"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowNewTask(false)} className="rounded-xl border border-[var(--border-strong)] px-4 py-2 text-sm">
                  {t("books_cancel")}
                </button>
                <button type="submit" className="btn-accent rounded-xl px-5 py-2 text-sm font-semibold">
                  {t("tasks_create_task")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Idea / Project Outline Modal */}
      {showOutlineModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/65 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setShowOutlineModal(false)}
        >
          <div
            className="surface-card w-full max-w-lg rounded-t-3xl p-6 shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold">{t("tasks_new_project_outline")}</h2>
              <button type="button" onClick={() => setShowOutlineModal(false)} className="rounded-xl p-1.5 hover:bg-[var(--bg-subtle)]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateOutline} className="space-y-3.5">
              <input
                type="text"
                value={outlineName}
                onChange={(e) => setOutlineName(e.target.value)}
                placeholder={t("tasks_project_name_placeholder")}
                required
                className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 py-2.5 text-sm font-semibold outline-none"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={outlineStatus}
                  onChange={(e) => setOutlineStatus(e.target.value as ProjectStatus)}
                  className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2 text-sm"
                >
                  <option value="idea">{t("tasks_project_idea")}</option>
                  <option value="active">{t("tasks_project_active")}</option>
                  <option value="paused">{t("tasks_project_paused")}</option>
                </select>
                <input
                  type="color"
                  value={outlineColor}
                  onChange={(e) => setOutlineColor(e.target.value)}
                  className="h-10 w-full cursor-pointer rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] p-1"
                />
              </div>
              <textarea
                rows={2}
                value={outlineDesc}
                onChange={(e) => setOutlineDesc(e.target.value)}
                placeholder={t("tasks_goal_placeholder")}
                className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 py-2 text-sm outline-none"
              />
              <textarea
                rows={5}
                value={outlineLines}
                onChange={(e) => setOutlineLines(e.target.value)}
                placeholder={t("tasks_outline_placeholder")}
                className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 py-2.5 font-mono text-xs outline-none"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowOutlineModal(false)} className="rounded-xl border border-[var(--border-strong)] px-4 py-2 text-sm">
                  {t("books_cancel")}
                </button>
                <button type="submit" className="btn-accent rounded-xl px-5 py-2 text-sm font-semibold">
                  {t("tasks_save_outline")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
