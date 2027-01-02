import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { AppShell } from "./components/AppShell";
import { AuthGate } from "./components/AuthGate";
import { BackendRestartBanner } from "./components/BackendRestartBanner";
import { PwaUpdateBanner } from "./components/PwaUpdateBanner";
import { QuickCaptureSheet } from "./components/QuickCaptureSheet";
import { UniversalSearchModal, type CommandActionId } from "./components/UniversalSearchModal";
import type { TaskPrefill } from "./features/tasks/TasksView";

const TodayView = lazy(() => import("./features/overview/TodayView").then((module) => ({ default: module.TodayView })));
const BooksView = lazy(() => import("./features/books/BooksView").then((module) => ({ default: module.BooksView })));
const HabitsView = lazy(() => import("./features/habits/HabitsView").then((module) => ({ default: module.HabitsView })));
const JournalView = lazy(() => import("./features/journal/JournalView").then((module) => ({ default: module.JournalView })));
const RecordsView = lazy(() => import("./features/records/RecordsView").then((module) => ({ default: module.RecordsView })));
const SettingsView = lazy(() => import("./features/settings/SettingsView").then((module) => ({ default: module.SettingsView })));
const TasksView = lazy(() => import("./features/tasks/TasksView").then((module) => ({ default: module.TasksView })));
const VoiceView = lazy(() => import("./features/voice/VoiceView").then((module) => ({ default: module.VoiceView })));
import { apiGet, apiPost, apiPut, setOnUnauthorized, setToken } from "./lib/apiClient";
import {
  applyLanguage,
  I18nProvider,
  loadCachedIconLabels,
  loadCachedLanguage,
  saveCachedIconLabels,
} from "./lib/i18n";
import { requestPersistentStorage } from "./lib/offlineDb";
import { DEFAULT_APP_SETTINGS } from "./lib/settingsDefaults";
import { flushOutbox, startAutoSync, useSyncStatus } from "./lib/syncEngine";
import { applyTextSize, applyTheme, loadCachedTextSize, loadCachedTheme, saveCachedTextSize } from "./lib/theme";
import type { AppSettings, AuthStatus, LanguageType, NavTab, SearchHit } from "./types/api";

const CACHED_THEME = loadCachedTheme();
const CACHED_LANG = loadCachedLanguage();
const CACHED_ICON_LABELS = loadCachedIconLabels();
const CACHED_TEXT_SIZE = loadCachedTextSize();
applyTheme(CACHED_THEME.theme, CACHED_THEME.theme_style, false);
applyTextSize(CACHED_TEXT_SIZE);
applyLanguage(CACHED_LANG, false);

const DEFAULT_SETTINGS: AppSettings = {
  ...DEFAULT_APP_SETTINGS,
  theme: CACHED_THEME.theme,
  theme_style: CACHED_THEME.theme_style,
  language: CACHED_LANG,
  show_icon_labels: CACHED_ICON_LABELS,
  text_size: CACHED_TEXT_SIZE,
};

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>("today");
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [previewPrefs, setPreviewPrefs] = useState<{
    language?: LanguageType;
    show_icon_labels?: boolean;
    text_size?: AppSettings["text_size"];
  }>({});
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [healthOnline, setHealthOnline] = useState(true);
  const [backendStatus, setBackendStatus] = useState<{ restart_required: boolean; restart_supported: boolean } | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [quickCaptureOpen, setQuickCaptureOpen] = useState(false);
  const [todayRefreshTrigger, setTodayRefreshTrigger] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  const [openJournalEntryId, setOpenJournalEntryId] = useState<string | null>(null);
  const [newJournalTrigger, setNewJournalTrigger] = useState(0);
  const [openRecordId, setOpenRecordId] = useState<string | null>(null);
  const [openBookId, setOpenBookId] = useState<string | null>(null);
  const [openTaskId, setOpenTaskId] = useState<string | null>(null);
  const [prefillTask, setPrefillTask] = useState<TaskPrefill | null>(null);
  const syncStatus = useSyncStatus();

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2800);
  }, []);

  useEffect(() => {
    void requestPersistentStorage();
    startAutoSync((syncedCount) => {
      showToast(`Synced ${syncedCount} offline change${syncedCount === 1 ? "" : "s"}`);
    });
  }, [showToast]);

  const bootstrap = useCallback(async () => {
    try {
      await apiGet("/api/health");
      setHealthOnline(true);
    } catch {
      setHealthOnline(false);
    }

    try {
      const status = await apiGet<AuthStatus>("/api/auth/status");
      setAuthStatus(status);
      if (status.auth_enforced && !status.authenticated) {
        return;
      }
      const loaded = await apiGet<AppSettings>("/api/settings");
      setSettings(loaded);
      applyTheme(loaded.theme, loaded.theme_style);
      applyLanguage(loaded.language);
      saveCachedIconLabels(loaded.show_icon_labels);
      saveCachedTextSize(loaded.text_size);
      applyTextSize(loaded.text_size);

      const urlParams = new URLSearchParams(window.location.search);
      const queryTab = urlParams.get("tab") as NavTab | null;
      const action = urlParams.get("action");
      if (queryTab && ["today", "journal", "records", "books", "tasks", "habits", "voice", "trash", "settings"].includes(queryTab)) {
        setActiveTab(queryTab);
        if (queryTab === "journal" && action === "new") {
          setNewJournalTrigger((n) => n + 1);
        } else if (action === "capture") {
          setQuickCaptureOpen(true);
        }
      } else {
        setActiveTab(loaded.default_tab || "today");
      }
    } catch {
      // ignore if offline or locked
    }
  }, []);

  useEffect(() => {
    setOnUnauthorized(() => {
      setAuthStatus((prev) =>
        prev ? { ...prev, authenticated: false } : { auth_enforced: true, owner_provisioned: true, authenticated: false },
      );
    });
    void bootstrap();
    return () => setOnUnauthorized(null);
  }, [bootstrap]);

  useEffect(() => {
    if (!authStatus?.owner_provisioned || !authStatus.authenticated) {
      setBackendStatus(null);
      return;
    }
    let stopped = false;
    const checkBackendStatus = async () => {
      try {
        const status = await apiGet<{ restart_required: boolean; restart_supported: boolean }>("/api/system/backend-status");
        if (!stopped) setBackendStatus(status);
      } catch {
        if (!stopped) setBackendStatus(null);
      }
    };
    void checkBackendStatus();
    const interval = window.setInterval(() => void checkBackendStatus(), 30_000);
    return () => {
      stopped = true;
      window.clearInterval(interval);
    };
  }, [authStatus?.authenticated, authStatus?.owner_provisioned]);

  useEffect(() => {
    if (settings.theme !== "system" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyTheme(settings.theme, settings.theme_style, false);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [settings.theme, settings.theme_style]);

  useEffect(() => {
    function onKeyDown(ev: KeyboardEvent) {
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "k") {
        ev.preventDefault();
        setSearchOpen(true);
      } else if (ev.altKey && ev.key.toLowerCase() === "n") {
        ev.preventDefault();
        setQuickCaptureOpen(true);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleToggleLanguage = useCallback(() => {
    setSettings((prev) => {
      const nextLang: LanguageType = prev.language === "kn" ? "en" : "kn";
      applyLanguage(nextLang);
      void apiPut<AppSettings>("/api/settings", { language: nextLang }).catch(() => {});
      return { ...prev, language: nextLang };
    });
  }, []);

  async function handleSignOut() {
    try {
      await apiPost("/api/auth/sign-out", {});
    } catch {
      // ignore
    }
    setToken("");
    setAuthStatus((prev) => (prev ? { ...prev, authenticated: false } : prev));
    showToast("Signed out");
  }

  function handleSelectSearchHit(hit: SearchHit) {
    if (hit.entity_type === "journal") {
      setActiveTab("journal");
      setOpenJournalEntryId(hit.id);
    } else if (hit.entity_type === "habit") {
      setActiveTab("habits");
    } else if (hit.entity_type === "record") {
      setActiveTab("records");
      setOpenRecordId(hit.id);
    } else if (hit.entity_type === "book") {
      setActiveTab("books");
      setOpenBookId(hit.id);
    } else if (hit.entity_type === "book_note") {
      setActiveTab("books");
      setOpenBookId(hit.parent_id || hit.id);
    } else if (hit.entity_type === "task") {
      setActiveTab("tasks");
      setOpenTaskId(hit.id);
    }
  }

  function handleRunCommand(commandId: CommandActionId) {
    if (commandId === "open_today") {
      setActiveTab("today");
    } else if (commandId === "quick_capture") {
      setQuickCaptureOpen(true);
    } else if (commandId === "new_daily_note") {
      setActiveTab("journal");
      setNewJournalTrigger((n) => n + 1);
    } else if (commandId === "open_tasks") {
      setActiveTab("tasks");
    } else if (commandId === "open_habits") {
      setActiveTab("habits");
    } else if (commandId === "open_voice") {
      setActiveTab("voice");
    } else if (commandId === "open_settings") {
      setActiveTab("settings");
    }
  }

  const needsAuth = Boolean(authStatus?.auth_enforced && !authStatus.authenticated);

  const effectiveLang = previewPrefs.language ?? settings.language;
  const effectiveShowIconLabels = previewPrefs.show_icon_labels ?? settings.show_icon_labels;

  return (
    <I18nProvider
      lang={effectiveLang}
      showIconLabels={effectiveShowIconLabels}
      onToggleLanguage={handleToggleLanguage}
    >
      <AppShell
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenQuickCapture={() => setQuickCaptureOpen(true)}
        healthOnline={healthOnline && syncStatus.isOnline}
        pendingSyncCount={syncStatus.pendingCount}
        isSyncing={syncStatus.isSyncing}
        onSyncNow={async () => {
          const res = await flushOutbox();
          showToast(res.synced > 0 ? `Synced ${res.synced} queued item(s)` : "Sync up to date");
        }}
        authEnforced={Boolean(authStatus?.auth_enforced)}
        onSignOut={handleSignOut}
        toast={toast}
      >
        <Suspense fallback={<div className="surface-card min-h-40 animate-pulse rounded-2xl p-5" role="status" aria-label="Loading screen" />}>
        {activeTab === "today" && (
          <TodayView
            refreshTrigger={todayRefreshTrigger}
            savedViews={settings.saved_views || []}
            onOpenQuickCapture={() => setQuickCaptureOpen(true)}
            onOpenTab={setActiveTab}
            onOpenNewJournal={() => {
              setActiveTab("journal");
              setNewJournalTrigger((n) => n + 1);
            }}
            onOpenJournalEntry={(entryId) => {
              setOpenJournalEntryId(entryId);
              setActiveTab("journal");
            }}
            onOpenTask={(taskId) => {
              setOpenTaskId(taskId);
              setActiveTab("tasks");
            }}
            onOpenBook={(bookId) => {
              setOpenBookId(bookId);
              setActiveTab("books");
            }}
            onOpenRecord={(recordId) => {
              setOpenRecordId(recordId);
              setActiveTab("records");
            }}
            showToast={showToast}
          />
        )}
        {(activeTab === "journal" || activeTab === "trash") && (
          <JournalView
            initialSubView={activeTab === "trash" ? "trash" : "calendar"}
            defaultBookId={settings.default_journal_book}
            templates={settings.journal_templates || []}
            openEntryId={openJournalEntryId}
            openNewTrigger={newJournalTrigger}
            onClearOpenEntryId={() => setOpenJournalEntryId(null)}
            onCreateTaskFromEntry={(entry, customTitle) => {
              setPrefillTask({
                title: customTitle || entry.title || "Follow up on journal note",
                description: entry.body.slice(0, 300),
                source_entry_id: entry.id,
              });
              setActiveTab("tasks");
            }}
            showToast={showToast}
          />
        )}
        {activeTab === "records" && (
          <RecordsView
            openRecordId={openRecordId}
            onClearOpenRecordId={() => setOpenRecordId(null)}
            onCreateReminderTask={(record) => {
              setPrefillTask({
                title: `Follow up: ${record.title}`,
                description: record.notes || record.subtitle,
                due_date: record.expiry_or_next_date || null,
              });
              setActiveTab("tasks");
            }}
            showToast={showToast}
          />
        )}
        {activeTab === "books" && (
          <BooksView
            openBookId={openBookId}
            onClearOpenBookId={() => setOpenBookId(null)}
            showToast={showToast}
          />
        )}
        {activeTab === "tasks" && (
          <TasksView
            defaultPriority={settings.default_task_priority}
            prefillTask={prefillTask}
            onClearPrefill={() => setPrefillTask(null)}
            openTaskId={openTaskId}
            onClearOpenTaskId={() => setOpenTaskId(null)}
            onOpenSourceNote={(entryId) => {
              setOpenJournalEntryId(entryId);
              setActiveTab("journal");
            }}
            showToast={showToast}
          />
        )}
        {activeTab === "habits" && <HabitsView showToast={showToast} />}
        {activeTab === "voice" && <VoiceView showToast={showToast} />}
        {activeTab === "settings" && (
          <SettingsView
            settings={settings}
            onPreviewUiPrefs={setPreviewPrefs}
            onSettingsUpdated={(updated) => {
              setSettings(updated);
              setPreviewPrefs({});
              applyTheme(updated.theme, updated.theme_style);
              applyLanguage(updated.language);
              saveCachedIconLabels(updated.show_icon_labels);
              saveCachedTextSize(updated.text_size);
              applyTextSize(updated.text_size);
            }}
            showToast={showToast}
          />
        )}
        </Suspense>
      </AppShell>

      {needsAuth && <AuthGate onSignedIn={() => void bootstrap()} />}

      <UniversalSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSelectHit={handleSelectSearchHit}
        onRunCommand={handleRunCommand}
      />

      <QuickCaptureSheet
        open={quickCaptureOpen}
        defaultJournalBook={settings.default_journal_book}
        defaultTaskPriority={settings.default_task_priority}
        onClose={() => setQuickCaptureOpen(false)}
        onCaptured={() => setTodayRefreshTrigger((n) => n + 1)}
        onNavigateTab={setActiveTab}
        showToast={showToast}
      />

      <PwaUpdateBanner />
      {authStatus?.owner_provisioned && authStatus.authenticated && <BackendRestartBanner status={backendStatus} />}
    </I18nProvider>
  );
}
