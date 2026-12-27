import { useEffect, useState } from "react";
import {
  Bell,
  CloudUpload,
  Database,
  HardDrive,
  Monitor,
  Moon,
  RefreshCw,
  RotateCcw,
  Save,
  Server,
  Sun,
  Trash2,
} from "lucide-react";
import { IconTile } from "../../components/IconTile";
import { apiGet, apiPost, apiPut } from "../../lib/apiClient";
import { getCacheStats } from "../../lib/offlineDb";
import {
  getCurrentBrowserSubscription,
  getPushConfig,
  isPushSupported,
  sendTestPush,
  subscribeBrowserPush,
  unsubscribeBrowserPush,
  type PushConfigResponse,
} from "../../lib/pushClient";
import { clearOfflineCacheAndRefresh, flushOutbox, useSyncStatus } from "../../lib/syncEngine";
import { applyLanguage, useI18n } from "../../lib/i18n";
import { applyTheme, THEME_STYLES } from "../../lib/theme";
import type {
  AppSettings,
  BackupStatus,
  DefaultTabType,
  JournalBook,
  SystemInfo,
  TaskViewDefaultType,
  ThemeType,
} from "../../types/api";

interface SettingsViewProps {
  settings: AppSettings;
  onPreviewUiPrefs?: (preview: { language?: AppSettings["language"]; show_icon_labels?: boolean }) => void;
  onSettingsUpdated: (updated: AppSettings) => void;
  showToast: (msg: string) => void;
}

function formatBytes(bytes?: number | null): string {
  if (!bytes) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function SettingsView({ settings, onPreviewUiPrefs, onSettingsUpdated, showToast }: SettingsViewProps) {
  const { t } = useI18n();
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [books, setBooks] = useState<JournalBook[]>([]);
  const [sysInfo, setSysInfo] = useState<SystemInfo | null>(null);
  const [backup, setBackup] = useState<BackupStatus | null>(null);
  const [saving, setSaving] = useState(false);
  const [cachedCount, setCachedCount] = useState(0);
  const [pushCfg, setPushCfg] = useState<PushConfigResponse | null>(null);
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const syncStatus = useSyncStatus();

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  useEffect(() => {
    applyTheme(draft.theme, draft.theme_style, false);
    applyLanguage(draft.language, false);
    onPreviewUiPrefs?.({
      language: draft.language,
      show_icon_labels: draft.show_icon_labels,
    });
  }, [draft.theme, draft.theme_style, draft.language, draft.show_icon_labels, onPreviewUiPrefs]);

  useEffect(() => {
    return () => {
      applyTheme(settings.theme, settings.theme_style, false);
      applyLanguage(settings.language, false);
      onPreviewUiPrefs?.({});
    };
  }, [settings.theme, settings.theme_style, settings.language, onPreviewUiPrefs]);

  useEffect(() => {
    getPushConfig().then(setPushCfg).catch(() => {});
    getCurrentBrowserSubscription()
      .then((sub) => setPushSubscribed(Boolean(sub)))
      .catch(() => {});
  }, []);

  useEffect(() => {
    getCacheStats()
      .then((s) => setCachedCount(s.cachedEntries))
      .catch(() => {});
  }, [syncStatus.pendingCount, syncStatus.lastSyncedAt]);

  useEffect(() => {
    Promise.all([
      apiGet<JournalBook[]>("/api/journal/books").catch(() => []),
      apiGet<SystemInfo>("/api/settings/system-info").catch(() => null),
      apiGet<BackupStatus>("/api/backups/status").catch(() => null),
    ]).then(([b, info, bk]) => {
      setBooks(b);
      setSysInfo(info);
      setBackup(bk);
    });
  }, []);

  async function handleSave() {
    setSaving(true);
    try {
      const updated = await apiPut<AppSettings>("/api/settings", {
        default_tab: draft.default_tab,
        theme: draft.theme,
        theme_style: draft.theme_style,
        language: draft.language,
        show_icon_labels: draft.show_icon_labels,
        default_region: draft.default_region,
        default_journal_book: draft.default_journal_book,
        default_task_view: draft.default_task_view,
        default_task_priority: draft.default_task_priority,
        show_completed_tasks: draft.show_completed_tasks,
        task_reminders_enabled: draft.task_reminders_enabled,
        default_task_reminder_time: draft.default_task_reminder_time,
        habit_reminder_enabled: draft.habit_reminder_enabled,
        habit_reminder_time: draft.habit_reminder_time,
      });
      onSettingsUpdated(updated);
      showToast("Settings saved");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setSaving(false);
    }
  }

  async function handleReset() {
    if (!window.confirm("Reset all UI app preferences to defaults?")) return;
    try {
      const updated = await apiPost<AppSettings>("/api/settings/reset", {});
      setDraft(updated);
      onSettingsUpdated(updated);
      showToast("Settings reset to defaults");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Reset failed");
    }
  }

  const themeOptions: { id: ThemeType; label: string; icon: typeof Sun }[] = [
    { id: "system", label: t("settings_mode_system"), icon: Monitor },
    { id: "light", label: t("settings_mode_light"), icon: Sun },
    { id: "dark", label: t("settings_mode_dark"), icon: Moon },
  ];

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-bold tracking-tight sm:text-2xl">{t("settings_title")}</h1>
          <p className="hidden text-sm text-[var(--text-muted)] sm:block">
            {t("settings_subtitle")}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <IconTile icon={RotateCcw} label={t("settings_reset")} showLabel={false} onClick={handleReset} />
          <IconTile icon={Save} label={t("settings_save")} tone="accent" showLabel={false} disabled={saving} onClick={handleSave} />
        </div>
      </div>

      {/* Appearance & Language */}
      <section className="surface-card rounded-2xl p-4 sm:rounded-3xl sm:p-6">
        <h2 className="text-base font-semibold">{t("settings_appearance")}</h2>
        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
          {t("settings_appearance_desc")}
        </p>

        <div className="mt-4">
          <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            {t("settings_language")}
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:max-w-xs">
            {(
              [
                { id: "kn", label: "ಕನ್ನಡ" },
                { id: "en", label: "English" },
              ] as const
            ).map((opt) => {
              const active = draft.language === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, language: opt.id }))}
                  className={`rounded-2xl border px-3 py-2.5 text-sm font-semibold transition ${
                    active
                      ? "border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 text-[var(--text-secondary)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <label className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-[var(--bg-subtle)] px-4 py-3">
          <div>
            <div className="text-sm font-semibold">{t("settings_show_icon_labels")}</div>
            <div className="text-xs text-[var(--text-muted)]">{t("settings_show_icon_labels_desc")}</div>
          </div>
          <input
            type="checkbox"
            checked={draft.show_icon_labels}
            onChange={(e) => setDraft((d) => ({ ...d, show_icon_labels: e.target.checked }))}
            className="h-4 w-4 shrink-0 accent-[var(--accent-primary)]"
          />
        </label>

        <div className="mt-4">
          <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            {t("settings_color_mode")}
          </div>
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
            {themeOptions.map((opt) => {
              const Icon = opt.icon;
              const active = draft.theme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, theme: opt.id }))}
                  className={`flex flex-col items-center gap-1.5 rounded-2xl border p-3 text-xs font-medium transition sm:gap-2 sm:p-4 sm:text-sm ${
                    active
                      ? "border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 text-[var(--text-secondary)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-5">
          <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            {t("settings_theme_style")}
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
            {THEME_STYLES.map((style) => {
              const active = draft.theme_style === style.id;
              return (
                <button
                  key={style.id}
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, theme_style: style.id }))}
                  className={`flex items-center gap-3 rounded-2xl border p-3.5 text-left transition ${
                    active
                      ? "border-[var(--accent-primary)] bg-[var(--accent-soft)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 hover:border-[var(--border-strong)]"
                  }`}
                >
                  <span
                    className="h-9 w-9 shrink-0 rounded-xl border border-black/15 shadow-inner dark:border-white/20"
                    style={{ background: style.swatch }}
                    aria-hidden="true"
                  />
                  <span className="min-w-0">
                    <span
                      className={`block truncate text-sm font-semibold ${
                        active ? "text-[var(--accent-primary)]" : "text-[var(--text-primary)]"
                      }`}
                    >
                      {style.label}
                    </span>
                    <span className="block truncate text-[11px] text-[var(--text-muted)]">
                      {style.description}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Workspace Defaults */}
      <section className="surface-card rounded-2xl p-4 sm:rounded-3xl sm:p-6">
        <h2 className="text-base font-semibold">{t("settings_defaults")}</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Default Tab</span>
            <select
              value={draft.default_tab}
              onChange={(e) => setDraft((d) => ({ ...d, default_tab: e.target.value as DefaultTabType }))}
              className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2.5 text-sm outline-none"
            >
              <option value="journal">Journal</option>
              <option value="records">Records Vault</option>
              <option value="books">Books</option>
              <option value="tasks">Tasks</option>
              <option value="habits">Habits</option>
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Default Journal Book
            </span>
            <select
              value={draft.default_journal_book}
              onChange={(e) => setDraft((d) => ({ ...d, default_journal_book: e.target.value }))}
              className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2.5 text-sm outline-none"
            >
              {books.length === 0 && <option value={draft.default_journal_book}>{draft.default_journal_book}</option>}
              {books.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Default Task View
            </span>
            <select
              value={draft.default_task_view}
              onChange={(e) => setDraft((d) => ({ ...d, default_task_view: e.target.value as TaskViewDefaultType }))}
              className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2.5 text-sm outline-none"
            >
              <option value="all">All</option>
              <option value="today">Today</option>
              <option value="upcoming">Upcoming</option>
              <option value="someday">Someday</option>
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Default Task Priority
            </span>
            <select
              value={draft.default_task_priority}
              onChange={(e) => setDraft((d) => ({ ...d, default_task_priority: Number(e.target.value) }))}
              className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2.5 text-sm outline-none"
            >
              <option value={1}>P1 — Urgent</option>
              <option value={2}>P2 — High</option>
              <option value={3}>P3 — Medium</option>
              <option value={4}>P4 — Normal</option>
            </select>
          </label>

          <label className="block space-y-1.5 sm:col-span-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Default Region
            </span>
            <input
              type="text"
              value={draft.default_region}
              onChange={(e) => setDraft((d) => ({ ...d, default_region: e.target.value }))}
              className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-sm outline-none"
            />
          </label>

          <label className="flex items-center justify-between rounded-2xl bg-[var(--bg-subtle)] px-4 py-3 sm:col-span-2">
            <span className="text-sm font-medium">{t("settings_show_completed_tasks")}</span>
            <input
              type="checkbox"
              checked={draft.show_completed_tasks}
              onChange={(e) => setDraft((d) => ({ ...d, show_completed_tasks: e.target.checked }))}
              className="h-4 w-4 accent-[var(--accent-primary)]"
            />
          </label>
        </div>
      </section>

      {/* Reminders */}
      <section className="surface-card rounded-2xl p-4 sm:rounded-3xl sm:p-6">
        <div className="flex items-center gap-2">
          <Bell className="h-4 w-4 text-amber-500" />
          <h2 className="text-base font-semibold">{t("settings_reminders")}</h2>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="flex items-center justify-between rounded-2xl bg-[var(--bg-subtle)] p-4">
            <div>
              <div className="text-sm font-medium">Task reminders</div>
              <div className="text-xs text-[var(--text-muted)]">Default time: {draft.default_task_reminder_time}</div>
            </div>
            <div className="flex items-center gap-2.5">
              <input
                type="time"
                value={draft.default_task_reminder_time}
                onChange={(e) => setDraft((d) => ({ ...d, default_task_reminder_time: e.target.value }))}
                className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 text-xs"
              />
              <input
                type="checkbox"
                checked={draft.task_reminders_enabled}
                onChange={(e) => setDraft((d) => ({ ...d, task_reminders_enabled: e.target.checked }))}
                className="h-4 w-4 accent-[var(--accent-primary)]"
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-2xl bg-[var(--bg-subtle)] p-4">
            <div>
              <div className="text-sm font-medium">Habit reminders</div>
              <div className="text-xs text-[var(--text-muted)]">Evening nudge: {draft.habit_reminder_time}</div>
            </div>
            <div className="flex items-center gap-2.5">
              <input
                type="time"
                value={draft.habit_reminder_time}
                onChange={(e) => setDraft((d) => ({ ...d, habit_reminder_time: e.target.value }))}
                className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 text-xs"
              />
              <input
                type="checkbox"
                checked={draft.habit_reminder_enabled}
                onChange={(e) => setDraft((d) => ({ ...d, habit_reminder_enabled: e.target.checked }))}
                className="h-4 w-4 accent-[var(--accent-primary)]"
              />
            </div>
          </div>
        </div>

        {/* Web Push Device Subscription */}
        <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="text-sm font-semibold">Phone / Browser Push Notifications (VAPID)</div>
            <div className="text-xs text-[var(--text-muted)]">
              {!isPushSupported()
                ? "Not supported in this browser."
                : !pushCfg?.enabled
                  ? "Configure VAPID keys in server config.yaml (`python -m app.modules.push --generate-vapid`)."
                  : pushSubscribed
                    ? `Enabled on this device (${pushCfg.subscription_count} subscribed device(s)).`
                    : "Enable to receive task & habit reminders in your notification shade."}
            </div>
          </div>
          {isPushSupported() && pushCfg?.enabled && pushCfg.vapid_public_key && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={pushBusy}
                onClick={async () => {
                  setPushBusy(true);
                  try {
                    if (pushSubscribed) {
                      await unsubscribeBrowserPush();
                      setPushSubscribed(false);
                      showToast("Push notifications disabled on this device");
                    } else {
                      await subscribeBrowserPush(pushCfg.vapid_public_key!);
                      setPushSubscribed(true);
                      showToast("Push notifications enabled!");
                    }
                    setPushCfg(await getPushConfig());
                  } catch (err) {
                    showToast(err instanceof Error ? err.message : "Push setup failed");
                  } finally {
                    setPushBusy(false);
                  }
                }}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold ${
                  pushSubscribed
                    ? "border border-[var(--border-strong)] bg-[var(--bg-surface)]"
                    : "btn-accent"
                }`}
              >
                {pushSubscribed ? "Disable" : "Enable Push"}
              </button>
              {pushSubscribed && (
                <button
                  type="button"
                  disabled={pushBusy}
                  onClick={async () => {
                    setPushBusy(true);
                    try {
                      const res = await sendTestPush();
                      showToast(`Sent test push to ${res.sent} device(s)`);
                    } catch (err) {
                      showToast(err instanceof Error ? err.message : "Test push failed");
                    } finally {
                      setPushBusy(false);
                    }
                  }}
                  className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold"
                >
                  Send Test
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Diagnostics & Backups */}
      <div className="grid gap-4 md:grid-cols-3">
        <section className="surface-card rounded-3xl p-6">
          <div className="flex items-center gap-2">
            <CloudUpload className="h-4 w-4 text-amber-500" />
            <h2 className="text-base font-semibold">Offline Cache & Sync</h2>
          </div>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-[var(--text-muted)]">Connection</dt>
              <dd className="font-semibold">{syncStatus.isOnline ? "Online" : "Offline"}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[var(--text-muted)]">Pending Outbox</dt>
              <dd className="font-semibold">{syncStatus.pendingCount}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[var(--text-muted)]">Cached Collections</dt>
              <dd>{cachedCount}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[var(--text-muted)]">Last Synced</dt>
              <dd className="text-xs">
                {syncStatus.lastSyncedAt ? new Date(syncStatus.lastSyncedAt).toLocaleTimeString() : "—"}
              </dd>
            </div>
          </dl>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              disabled={syncStatus.isSyncing}
              onClick={async () => {
                const res = await flushOutbox();
                showToast(res.synced > 0 ? `Synced ${res.synced} queued item(s)` : "Already up to date");
              }}
              className="btn-accent inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncStatus.isSyncing ? "animate-spin" : ""}`} />
              <span>Sync Now</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                await clearOfflineCacheAndRefresh();
                setCachedCount(0);
                showToast("Offline read cache cleared");
              }}
              title="Clear local read cache"
              className="inline-flex items-center justify-center rounded-xl border border-[var(--border-strong)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </section>

        <section className="surface-card rounded-3xl p-6">
          <div className="flex items-center gap-2">
            <HardDrive className="h-4 w-4 text-emerald-500" />
            <h2 className="text-base font-semibold">Local Backups</h2>
          </div>
          {backup ? (
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-[var(--text-muted)]">Snapshots</dt>
                <dd className="font-semibold">{backup.snapshot_count}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[var(--text-muted)]">Latest</dt>
                <dd className="truncate font-mono text-xs">{backup.latest_snapshot || "None yet"}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--text-muted)]">Size</dt>
                <dd>{formatBytes(backup.latest_size_bytes)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--text-muted)]">Age Encryption</dt>
                <dd>{backup.age_encryption_configured ? "Configured" : "Not configured"}</dd>
              </div>
            </dl>
          ) : (
            <p className="mt-3 text-sm text-[var(--text-muted)]">Backup status unavailable.</p>
          )}
        </section>

        <section className="surface-card rounded-3xl p-6">
          <div className="flex items-center gap-2">
            <Server className="h-4 w-4 text-[var(--accent-primary)]" />
            <h2 className="text-base font-semibold">Server Diagnostics</h2>
          </div>
          {sysInfo ? (
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-[var(--text-muted)]">Owner Auth</dt>
                <dd className="font-medium">{sysInfo.auth_enforced ? `Enforced (${sysInfo.session_hours}h)` : "Local dev"}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--text-muted)]">Transcription</dt>
                <dd className="font-mono text-xs">{sysInfo.transcription_backend} / {sysInfo.transcription_model}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--text-muted)]">Max Upload</dt>
                <dd>{sysInfo.max_upload_mb} MB</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[var(--text-muted)]">Config Source</dt>
                <dd className="truncate font-mono text-xs">{sysInfo.config_source}</dd>
              </div>
            </dl>
          ) : (
            <div className="mt-3 flex items-center gap-2 text-sm text-[var(--text-muted)]">
              <Database className="h-4 w-4" />
              <span>Loading server info…</span>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
