import { useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import {
  Archive,
  BookOpen,
  CheckSquare,
  Flame,
  LogOut,
  Mic,
  NotebookPen,
  RefreshCw,
  Search,
  Settings,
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
  healthOnline: boolean;
  pendingSyncCount: number;
  isSyncing: boolean;
  onSyncNow: () => void;
  authEnforced: boolean;
  onSignOut: () => void;
  toast: string | null;
  children: ReactNode;
}

const PRIMARY_NAV_ITEMS: { id: NavTab; labelKey: MessageKey; icon: typeof NotebookPen }[] = [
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
  const [showSubtopicTray, setShowSubtopicTray] = useState(true);

  useLayoutEffect(() => {
    const previousRestoration = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    window.scrollTo(0, 0);
    return () => {
      window.history.scrollRestoration = previousRestoration;
    };
  }, []);

  useEffect(() => {
    setShowSubtopicTray(true);
  }, [activeTab]);

  useEffect(() => {
    const mobileViewport = window.matchMedia("(max-width: 639px)");
    let previousScrollY = window.scrollY;
    let previousDirection = 0;
    let accumulatedScrollDistance = 0;

    function updateTrayVisibility() {
      const currentScrollY = Math.max(0, window.scrollY);
      const pageHeight = Math.max(document.documentElement.scrollHeight, document.body.scrollHeight);
      const isNearPageEnd = currentScrollY + window.innerHeight >= pageHeight - 48;
      if (!mobileViewport.matches) {
        setShowSubtopicTray(true);
      } else if (currentScrollY <= 24) {
        setShowSubtopicTray(true);
      } else if (isNearPageEnd) {
        // Keep layout height stable at the bottom so collapsing the row cannot bounce scroll position.
        setShowSubtopicTray(true);
      } else if (trayHost?.contains(document.activeElement)) {
        setShowSubtopicTray(true);
      } else {
        const delta = currentScrollY - previousScrollY;
        const direction = Math.sign(delta);
        if (Math.abs(delta) >= 2) {
          if (direction !== previousDirection) accumulatedScrollDistance = 0;
          previousDirection = direction;
          accumulatedScrollDistance += Math.abs(delta);
          if (direction > 0 && showSubtopicTray && accumulatedScrollDistance >= 32) {
            setShowSubtopicTray(false);
          } else if (direction < 0 && !showSubtopicTray && accumulatedScrollDistance >= 20) {
            setShowSubtopicTray(true);
          }
        }
      }
      previousScrollY = currentScrollY;
      if (!mobileViewport.matches || currentScrollY <= 24 || isNearPageEnd || trayHost?.contains(document.activeElement)) {
        previousDirection = 0;
        accumulatedScrollDistance = 0;
      }
    }

    function handleViewportChange() {
      previousScrollY = window.scrollY;
      setShowSubtopicTray(true);
    }

    window.addEventListener("scroll", updateTrayVisibility, { passive: true });
    mobileViewport.addEventListener("change", handleViewportChange);
    return () => {
      window.removeEventListener("scroll", updateTrayVisibility);
      mobileViewport.removeEventListener("change", handleViewportChange);
    };
  }, [showSubtopicTray, trayHost]);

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
                  onSelectTab("journal");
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
                onSelectTab("journal");
              }}
              className="truncate px-1 text-xl font-bold tracking-tight sm:text-2xl"
            >
              {t("brand_title")}
            </button>

            <div className="flex items-center justify-end gap-1.5">
              {/* Portal host for the active section's 1-tap primary action (e.g. + Add) */}
              <div ref={setActionHost} className="flex items-center gap-1.5" />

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
            className="mx-auto grid max-w-5xl grid-cols-7 gap-1 px-2.5 py-1 sm:flex sm:justify-center sm:gap-2 sm:px-5"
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

          {/* Row 3: Active module subtopics stay in one horizontal strip */}
          {activeTab !== "settings" && activeTab !== "trash" && (
            <div
              aria-hidden={!showSubtopicTray}
              inert={!showSubtopicTray}
              className={`overflow-hidden border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 transition-[max-height,opacity] duration-200 motion-reduce:transition-none ${
                showSubtopicTray ? "max-h-24 opacity-100" : "max-h-0 border-transparent opacity-0"
              }`}
            >
              <div
                ref={setTrayHost}
                className={`mx-auto max-w-5xl ${showSubtopicTray ? "" : "pointer-events-none"}`}
              />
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
