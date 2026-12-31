import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  Archive,
  BookOpen,
  CheckSquare,
  ChevronDown,
  Flame,
  LogOut,
  Mic,
  NotebookPen,
  RefreshCw,
  Search,
  Settings,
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
  const [fanOutOpen, setFanOutOpen] = useState(false);
  const [trayHost, setTrayHost] = useState<HTMLDivElement | null>(null);
  const [actionHost, setActionHost] = useState<HTMLDivElement | null>(null);

  const closeFanOut = useCallback(() => setFanOutOpen(false), []);

  useEffect(() => {
    if (activeTab === "settings") {
      setFanOutOpen(false);
    }
  }, [activeTab]);

  useEffect(() => {
    if (!fanOutOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFanOutOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [fanOutOpen]);

  function handleNavClick(tab: NavTab) {
    if (tab === activeTab) {
      setFanOutOpen((prev) => !prev);
    } else {
      onSelectTab(tab);
      setFanOutOpen(true);
    }
  }

  return (
    <FanOutProvider
      trayHost={trayHost}
      actionHost={actionHost}
      isOpen={fanOutOpen}
      closeFanOut={closeFanOut}
    >
      <div className="flex min-h-screen w-full flex-col bg-transparent text-[var(--text-primary)]">
        {/* Unified Sticky Top Bar (Zero Horizontal Scroll on Mobile & Desktop) */}
        <header className="glass-bar sticky top-0 z-30 border-b">
          {/* Row 1: Brand + Active Quick Action + Utilities */}
          <div className="mx-auto grid max-w-5xl grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 py-2 sm:px-5 sm:py-2.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onSelectTab("journal");
                  setFanOutOpen(false);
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
                setFanOutOpen(false);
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
                  setFanOutOpen(false);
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
                  setFanOutOpen(false);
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

          {/* Row 2: Fixed 6-Icon Grid (Zero Horizontal Scroll on 360px+ Screens) */}
          <nav
            aria-label={t("nav_primary")}
            className="mx-auto grid max-w-5xl grid-cols-6 gap-1 px-2.5 pb-2 pt-0.5 sm:flex sm:justify-center sm:gap-2 sm:px-5"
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
                  aria-expanded={active ? fanOutOpen : undefined}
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
                  {active && (
                    <ChevronDown
                      className={`absolute right-1 top-1 h-2.5 w-2.5 opacity-80 transition-transform duration-200 ${
                        fanOutOpen ? "rotate-180" : ""
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Drop-Down Grid Fan-Out Tray (Overlay, Zero Horizontal Scroll) */}
          <div
            className={`absolute left-0 right-0 top-full z-40 origin-top border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-xl backdrop-blur-xl transition-all duration-200 ${
              fanOutOpen && activeTab !== "settings"
                ? "pointer-events-auto translate-y-0 opacity-100"
                : "pointer-events-none -translate-y-2 opacity-0"
            }`}
          >
            <div
              ref={setTrayHost}
              className="mx-auto max-w-5xl px-3 pb-3.5 pt-3 sm:px-5"
            />
          </div>
        </header>

        {/* Backdrop to auto-collapse fan-out tray when tapping outside */}
        {fanOutOpen && activeTab !== "settings" && (
          <button
            type="button"
            aria-label={t("close_options")}
            onClick={closeFanOut}
            className="fixed inset-0 z-20 bg-slate-950/25 backdrop-blur-[1px]"
          />
        )}

        {/* Main Content */}
        <main className="safe-bottom mx-auto w-full max-w-5xl flex-1 px-3 py-3 pb-8 sm:px-5 sm:py-5">
          {children}
        </main>

        {/* Toast */}
        {toast && (
          <div className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-2xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-xl dark:bg-slate-100 dark:text-slate-900">
            {toast}
          </div>
        )}
      </div>
    </FanOutProvider>
  );
}
