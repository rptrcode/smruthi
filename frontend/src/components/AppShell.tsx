import { useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import {
  Archive,
  BookOpen,
  CheckSquare,
  Download,
  Flame,
  LogOut,
  Mic,
  NotebookPen,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Sun,
  Trash2,
  WifiOff,
} from "lucide-react";
import { useI18n, type MessageKey } from "../lib/i18n";
import type { NavTab } from "../types/api";
import { FanOutProvider } from "./FanOutContext";

interface AppShellProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenSearch: () => void;
  onOpenQuickCapture: () => void;
  healthOnline: boolean;
  pendingSyncCount: number;
  isSyncing: boolean;
  onSyncNow: () => void;
  authEnforced: boolean;
  onSignOut: () => void;
  toast: string | null;
  children: ReactNode;
}

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const PRIMARY_NAV_ITEMS: { id: NavTab; labelKey: MessageKey; icon: typeof NotebookPen }[] = [
  { id: "today", labelKey: "nav_today", icon: Sun },
  { id: "journal", labelKey: "nav_journal", icon: NotebookPen },
  { id: "records", labelKey: "nav_records", icon: Archive },
  { id: "books", labelKey: "nav_books", icon: BookOpen },
  { id: "tasks", labelKey: "nav_tasks", icon: CheckSquare },
  { id: "habits", labelKey: "nav_habits", icon: Flame },
  { id: "voice", labelKey: "nav_voice", icon: Mic },
  { id: "trash", labelKey: "nav_trash", icon: Trash2 },
];

export function AppShell({
  activeTab,
  onSelectTab,
  onOpenSearch,
  onOpenQuickCapture,
  healthOnline,
  pendingSyncCount,
  isSyncing,
  onSyncNow,
  authEnforced,
  onSignOut,
  toast,
  children,
}: AppShellProps) {
  const { t, showIconLabels } = useI18n();
  const [trayHost, setTrayHost] = useState<HTMLDivElement | null>(null);
  const [actionHost, setActionHost] = useState<HTMLDivElement | null>(null);
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);

  useLayoutEffect(() => {
    const previousRestoration = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    window.scrollTo(0, 0);

    // Android's on-screen keyboard can shrink the visual viewport independently
    // of the layout viewport. Expose its height so shared sheets can stay usable.
    const visualViewport = window.visualViewport;
    const updateViewportHeight = () => {
      document.documentElement.style.setProperty(
        "--visual-viewport-height",
        `${visualViewport?.height ?? window.innerHeight}px`,
      );
    };
    updateViewportHeight();
    visualViewport?.addEventListener("resize", updateViewportHeight);
    window.addEventListener("resize", updateViewportHeight);

    return () => {
      visualViewport?.removeEventListener("resize", updateViewportHeight);
      window.removeEventListener("resize", updateViewportHeight);
      document.documentElement.style.removeProperty("--visual-viewport-height");
      window.history.scrollRestoration = previousRestoration;
    };
  }, []);

  useEffect(() => {
    const handleInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const handleInstalled = () => setInstallPrompt(null);
    window.addEventListener("beforeinstallprompt", handleInstallPrompt);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleInstallPrompt);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  function handleNavClick(tab: NavTab) {
    if (tab !== activeTab) onSelectTab(tab);
  }

  return (
    <FanOutProvider
      trayHost={trayHost}
      actionHost={actionHost}
    >
      <div className="app-shell flex w-full flex-col bg-transparent text-[var(--text-primary)]">
        {/* Unified Sticky Top Bar (Zero Horizontal Scroll on Mobile & Desktop) */}
        <header className="app-shell-header glass-bar sticky top-0 z-30 border-b">
          {/* Row 1: Brand + Active Quick Action + Utilities */}
          <div className="mx-auto grid max-w-5xl grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 px-3 py-1 sm:px-5 sm:py-1.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onSelectTab("today");
                }}
                aria-label={t("brand_title")}
                title={t("brand_title")}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 transition active:scale-95"
              >
                <img src="/icons/icon.svg" alt="" className="h-7 w-7 rounded-lg" />
              </button>

              {!healthOnline && (
                <span
                  title={t("offline")}
                  aria-label={t("offline")}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-amber-500/40 bg-amber-500/15 text-amber-600 dark:text-amber-400"
                >
                  <WifiOff className="h-5 w-5" />
                </span>
              )}

              {pendingSyncCount > 0 && (
                <button
                  type="button"
                  onClick={onSyncNow}
                  disabled={isSyncing}
                  aria-label={t("pending_sync")}
                  title={`${pendingSyncCount} ${t("pending_sync")}`}
                  className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-amber-500/40 bg-amber-500/15 text-amber-600 transition active:scale-95 dark:text-amber-400"
                >
                  <RefreshCw className={`h-5 w-5 ${isSyncing ? "animate-spin" : ""}`} />
                  <span className="absolute -right-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-extrabold text-slate-950">
                    {pendingSyncCount}
                  </span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                onSelectTab("today");
              }}
              className="truncate px-1 text-xl font-bold tracking-tight sm:text-2xl"
            >
              {t("brand_title")}
            </button>

            <div className="flex items-center justify-end gap-1.5">
              {/* Portal host for the active section's 1-tap primary action (e.g. + Add) */}
              <div ref={setActionHost} className="flex items-center gap-1.5" />

              {installPrompt && (
                <button
                  type="button"
                  onClick={async () => {
                    await installPrompt.prompt();
                    await installPrompt.userChoice;
                    setInstallPrompt(null);
                  }}
                  aria-label={t("pwa_install")}
                  title={t("pwa_install_summary")}
                  className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)] transition active:scale-95"
                >
                  <Download className="h-5 w-5" />
                </button>
              )}
              <button
                type="button"
                onClick={onOpenQuickCapture}
                aria-label={t("quick_capture")}
                title={`${t("quick_capture")} (Alt+N)`}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)] transition active:scale-95"
              >
                <Plus className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  onOpenSearch();
                }}
                aria-label={t("search_placeholder")}
                title={`${t("search_placeholder")} (Ctrl+K)`}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/80 text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] active:scale-95"
              >
                <Search className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelectTab("settings");
                }}
                aria-label={t("nav_settings")}
                title={t("nav_settings")}
                className={`flex h-10 w-10 items-center justify-center rounded-xl border transition active:scale-95 ${
                  activeTab === "settings"
                    ? "border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-subtle)]/80 text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Settings className="h-5 w-5" />
              </button>
              {authEnforced && (
                <button
                  type="button"
                  onClick={onSignOut}
                  aria-label={t("sign_out")}
                  title={t("sign_out")}
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/80 text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] active:scale-95"
                >
                  <LogOut className="h-5 w-5" />
                </button>
              )}
            </div>
          </div>

          {/* Row 2: Main module toolbar */}
          <nav
            aria-label={t("nav_primary")}
            className="mx-auto grid max-w-5xl grid-cols-4 gap-1 px-2.5 py-1 sm:flex sm:justify-center sm:gap-2 sm:px-5"
          >
            {PRIMARY_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              const label = t(item.labelKey);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  aria-label={label}
                  title={label}
                  aria-current={active ? "page" : undefined}
                  className={`relative flex w-full flex-col items-center justify-center rounded-xl border transition active:scale-95 ${
                    showIconLabels ? "min-h-[3.25rem] gap-0.5 px-1 py-1 sm:w-[4.5rem]" : "h-11 sm:w-12"
                  } ${
                    active
                      ? "border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-subtle)]/80 text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Icon className={showIconLabels ? "h-5 w-5 shrink-0" : "h-[22px] w-[22px]"} strokeWidth={active ? 2.25 : 1.9} />
                  {showIconLabels ? (
                    <span className="max-w-full truncate text-[10px] font-semibold leading-tight">
                      {label}
                    </span>
                  ) : (
                    <span className="sr-only">{label}</span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Row 3: Mobile subtopics are selected from a compact dropdown. */}
          {activeTab !== "today" && activeTab !== "settings" && activeTab !== "trash" && (
            <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70">
              <div ref={setTrayHost} className="mx-auto max-w-5xl" />
            </div>
          )}
        </header>

        {/* Main Content */}
        <main className="app-shell-content mx-auto w-full min-w-0 max-w-5xl flex-1 px-3 py-3 sm:px-5 sm:py-5">
          <div key={activeTab} className="motion-page">
            {children}
          </div>
        </main>

        {/* Toast */}
        {toast && (
          <div className="motion-toast fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-2xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-xl dark:bg-slate-100 dark:text-slate-900">
            {toast}
          </div>
        )}
      </div>
    </FanOutProvider>
  );
}
