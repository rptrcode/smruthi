import { escapeHtml, showToast } from "../../core/apiClient.js";
import { settingsApi } from "./settingsApi.js";

export function createSettingsController({ onSettingsUpdated }) {
  async function render(container, sidebarExtra) {
    sidebarExtra.innerHTML = "";
    const [settings, backup] = await Promise.all([
      settingsApi.getSettings(),
      settingsApi.getBackupStatus(),
    ]);

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1>Settings</h1>
          <div class="muted">UI-configurable preferences synced via /api/settings</div>
        </div>
      </div>

      <div class="stack" style="max-width:640px;">
        <form id="settings-form" class="card stack">
          <strong>App Preferences</strong>

          <label class="stack">
            <span class="muted">Default Landing Tab</span>
            <select name="default_tab" class="select">
              ${["journal", "tasks", "habits"]
                .map(
                  (t) =>
                    `<option value="${t}" ${settings.default_tab === t ? "selected" : ""}>${t[0].toUpperCase() + t.slice(1)}</option>`,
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
            <span class="muted">Default Tasks View</span>
            <select name="default_task_view" class="select">
              ${["today", "upcoming", "someday"]
                .map(
                  (v) =>
                    `<option value="${v}" ${settings.default_task_view === v ? "selected" : ""}>${v[0].toUpperCase() + v.slice(1)}</option>`,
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

          <label class="stack">
            <span class="muted">Default Region</span>
            <input name="default_region" class="input" value="${escapeHtml(settings.default_region)}" />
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
        default_task_view: fd.get("default_task_view"),
        default_task_priority: Number(fd.get("default_task_priority")),
        default_region: fd.get("default_region"),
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
