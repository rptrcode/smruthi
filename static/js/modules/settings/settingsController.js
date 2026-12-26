import { escapeHtml, showToast } from "../../core/apiClient.js";
import { settingsApi } from "./settingsApi.js";

export function createSettingsController({ onSettingsUpdated }) {
  async function render(container, sidebarExtra) {
    sidebarExtra.innerHTML = "";
    const [settings, backup, systemInfo, journalBooks] = await Promise.all([
      settingsApi.getSettings(),
      settingsApi.getBackupStatus(),
      settingsApi.getSystemInfo().catch(() => null),
      settingsApi.getJournalBooks().catch(() => [
        { id: "daily", name: "Daily Journal" },
        { id: "ideas", name: "Ideas & Notes" },
      ]),
    ]);

    const tabOptions = [
      { value: "journal", label: "Journal" },
      { value: "records", label: "Records" },
      { value: "books", label: "Books" },
      { value: "tasks", label: "Tasks" },
      { value: "habits", label: "Habits" },
    ];
    const taskViewOptions = [
      { value: "all", label: "All" },
      { value: "today", label: "Today" },
      { value: "upcoming", label: "Upcoming" },
      { value: "someday", label: "Someday" },
    ];

    const booksList = journalBooks.some((b) => b.id === settings.default_journal_book)
      ? journalBooks
      : [{ id: settings.default_journal_book, name: settings.default_journal_book }, ...journalBooks];

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1>Owner Settings</h1>
          <div class="muted">All user-configurable preferences synced via /api/settings across Web & Android</div>
        </div>
      </div>

      <div class="stack" style="max-width:680px;">
        <form id="settings-form" class="card stack">
          <strong>General & Navigation</strong>

          <label class="stack">
            <span class="muted">Default Landing Tab</span>
            <select name="default_tab" class="select">
              ${tabOptions
                .map(
                  (t) =>
                    `<option value="${t.value}" ${settings.default_tab === t.value ? "selected" : ""}>${t.label}</option>`,
                )
                .join("")}
            </select>
          </label>

          <label class="stack">
            <span class="muted">Theme</span>
            <select name="theme" class="select">
              ${["system", "light", "dark"]
                .map(
                  (t) =>
                    `<option value="${t}" ${settings.theme === t ? "selected" : ""}>${t[0].toUpperCase() + t.slice(1)}</option>`,
                )
                .join("")}
            </select>
          </label>

          <label class="stack">
            <span class="muted">Default Journal Book</span>
            <select name="default_journal_book" class="select">
              ${booksList
                .map(
                  (b) =>
                    `<option value="${escapeHtml(b.id)}" ${settings.default_journal_book === b.id ? "selected" : ""}>${escapeHtml(b.name)}</option>`,
                )
                .join("")}
            </select>
          </label>

          <label class="stack">
            <span class="muted">Default Region</span>
            <input name="default_region" class="input" value="${escapeHtml(settings.default_region)}" />
          </label>

          <hr style="border:none; border-top:1px solid var(--border); margin:4px 0;" />
          <strong>Tasks Defaults</strong>

          <label class="stack">
            <span class="muted">Default Tasks View</span>
            <select name="default_task_view" class="select">
              ${taskViewOptions
                .map(
                  (v) =>
                    `<option value="${v.value}" ${settings.default_task_view === v.value ? "selected" : ""}>${v.label}</option>`,
                )
                .join("")}
            </select>
          </label>

          <label class="stack">
            <span class="muted">Default New Task Priority</span>
            <select name="default_task_priority" class="select">
              ${[1, 2, 3, 4]
                .map(
                  (p) =>
                    `<option value="${p}" ${settings.default_task_priority === p ? "selected" : ""}>P${p}</option>`,
                )
                .join("")}
            </select>
          </label>

          <label class="row" style="cursor:pointer;">
            <input type="checkbox" name="show_completed_tasks" ${settings.show_completed_tasks ? "checked" : ""} />
            <span>Show completed tasks</span>
          </label>

          <hr style="border:none; border-top:1px solid var(--border); margin:4px 0;" />
          <strong>Notifications & Reminders (synced to Android)</strong>

          <div class="row-between">
            <label class="row" style="cursor:pointer;">
              <input type="checkbox" name="task_reminders_enabled" ${settings.task_reminders_enabled ? "checked" : ""} />
              <span>Task reminders</span>
            </label>
            <input type="time" name="default_task_reminder_time" class="input" style="width:140px;" value="${escapeHtml(settings.default_task_reminder_time || "09:00")}" />
          </div>

          <div class="row-between">
            <label class="row" style="cursor:pointer;">
              <input type="checkbox" name="habit_reminder_enabled" ${settings.habit_reminder_enabled ? "checked" : ""} />
              <span>Daily habit reminder</span>
            </label>
            <input type="time" name="habit_reminder_time" class="input" style="width:140px;" value="${escapeHtml(settings.habit_reminder_time || "20:00")}" />
          </div>

          <div class="row-between">
            <button type="button" id="reset-settings-btn" class="btn btn-ghost">Reset to Defaults</button>
            <button type="submit" class="btn btn-primary">Save Preferences</button>
          </div>
        </form>

        <div class="card stack">
          <strong>Server & Runtime Status (Read-Only)</strong>
          <div class="muted">Host & infrastructure settings are managed server-side in config.yaml.</div>
          ${
            systemInfo
              ? `
            <div class="muted">Owner Auth: <strong>${systemInfo.auth_enforced ? "Enforced" : "Local dev (unlocked)"}</strong> · Session TTL: ${systemInfo.session_hours}h</div>
            <div class="muted">Transcription: <strong>${escapeHtml(systemInfo.transcription_backend)}</strong> (model: ${escapeHtml(systemInfo.transcription_model)})</div>
            <div class="muted">Max Upload Size: ${systemInfo.max_upload_mb} MB · Config Source: ${escapeHtml(systemInfo.config_source)}</div>
          `
              : `<div class="muted">System diagnostics unavailable</div>`
          }
          <hr style="border:none; border-top:1px solid var(--border); margin:4px 0;" />
          <strong>Local Backup Status</strong>
          <div class="muted">Directory: ${escapeHtml(backup.backup_dir)}</div>
          <div class="muted">Snapshots: ${backup.snapshot_count} · Latest: ${escapeHtml(backup.latest_snapshot || "None yet")}</div>
          <div class="muted">Age encryption configured: ${backup.age_encryption_configured ? "Yes" : "No"}</div>
        </div>
      </div>
    `;

    container.querySelector("#settings-form").addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      const updated = await settingsApi.updateSettings({
        default_tab: fd.get("default_tab"),
        theme: fd.get("theme"),
        default_journal_book: fd.get("default_journal_book"),
        default_region: fd.get("default_region"),
        default_task_view: fd.get("default_task_view"),
        default_task_priority: Number(fd.get("default_task_priority")),
        show_completed_tasks: fd.get("show_completed_tasks") === "on",
        task_reminders_enabled: fd.get("task_reminders_enabled") === "on",
        default_task_reminder_time: fd.get("default_task_reminder_time") || "09:00",
        habit_reminder_enabled: fd.get("habit_reminder_enabled") === "on",
        habit_reminder_time: fd.get("habit_reminder_time") || "20:00",
      });
      onSettingsUpdated(updated);
      showToast("Settings saved");
    });

    container.querySelector("#reset-settings-btn").addEventListener("click", async () => {
      const reset = await settingsApi.resetSettings();
      onSettingsUpdated(reset);
      showToast("Settings reset to defaults");
      render(container, sidebarExtra);
    });
  }

  return { render };
}
