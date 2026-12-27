import type { ReactNode } from "react";
import {
  Archive,
  BookOpen,
  CheckSquare,
  CloudUpload,
  Flame,
  LogOut,
  Mic,
  NotebookPen,
  RefreshCw,
  Search,
  Settings,
  Wifi,
  WifiOff,
} from "lucide-react";
import type { NavTab } from "../types/api";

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

const NAV_ITEMS: { id: NavTab; label: string; shortLabel: string; icon: typeof NotebookPen; mobileBar?: boolean }[] = [
  { id: "journal", label: "Journal", shortLabel: "Journal", icon: NotebookPen, mobileBar: true },
  { id: "records", label: "Records Vault", shortLabel: "Records", icon: Archive, mobileBar: true },
  { id: "books", label: "Books", shortLabel: "Books", icon: BookOpen, mobileBar: true },
  { id: "tasks", label: "Tasks", shortLabel: "Tasks", icon: CheckSquare, mobileBar: true },
  { id: "habits", label: "Habits", shortLabel: "Habits", icon: Flame, mobileBar: true },
  { id: "voice", label: "Voice Notes", shortLabel: "Voice", icon: Mic, mobileBar: false },
  { id: "settings", label: "Settings", shortLabel: "Settings", icon: Settings, mobileBar: false },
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
  return (
    <div className="flex min-h-screen w-full bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-5 lg:flex">
        <div className="mb-5 flex items-center gap-3 px-1">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 via-slate-900 to-amber-500 text-base font-bold text-amber-100 shadow-md">
            ಸ್ಮೃ
          </div>
          <div>
            <div className="text-base font-bold tracking-tight">Smruthi</div>
            <div className="text-xs text-[var(--text-muted)]">Journal · Vault · Rhythm</div>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenSearch}
          className="mb-5 flex w-full items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-sm text-[var(--text-muted)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
        >
          <span className="flex items-center gap-2">
            <Search className="h-4 w-4" />
            <span>Search…</span>
          </span>
          <kbd className="rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[11px] font-medium">
            Ctrl K
          </kbd>
        </button>

        <nav className="flex-1 space-y-1" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-medium transition ${
                  active
                    ? "bg-[var(--accent-soft)] font-semibold text-indigo-600 dark:text-indigo-300"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mt-4 space-y-2 border-t border-[var(--border-subtle)] pt-4">
          {pendingSyncCount > 0 && (
            <button
              type="button"
              onClick={onSyncNow}
              disabled={isSyncing}
              className="flex w-full items-center justify-between rounded-2xl bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-700 transition hover:bg-amber-500/25 dark:text-amber-300"
            >
              <span className="inline-flex items-center gap-1.5">
                <CloudUpload className="h-3.5 w-3.5" />
                <span>{pendingSyncCount} pending sync</span>
              </span>
              <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? "animate-spin" : ""}`} />
            </button>
          )}
          <div className="flex items-center justify-between">
            <div
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
                healthOnline
                  ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                  : "bg-amber-500/15 text-amber-600 dark:text-amber-400"
              }`}
            >
              {healthOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              <span>{healthOnline ? "Connected" : "Offline"}</span>
            </div>
            {authEnforced && (
              <button
                type="button"
                onClick={onSignOut}
                title="Sign out"
                className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium text-[var(--text-muted)] transition hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign out</span>
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Top Bar */}
        <header className="glass-bar sticky top-0 z-30 flex items-center justify-between border-b px-4 py-3 lg:hidden">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 via-slate-900 to-amber-500 text-xs font-bold text-amber-100">
              ಸ್ಮೃ
            </div>
            <span className="text-base font-bold tracking-tight">Smruthi</span>
          </div>
          <div className="flex items-center gap-1.5">
            {pendingSyncCount > 0 && (
              <button
                type="button"
                onClick={onSyncNow}
                aria-label="Sync pending offline changes"
                className="inline-flex h-9 items-center gap-1 rounded-xl bg-amber-500/15 px-2.5 text-xs font-bold text-amber-600 dark:text-amber-400"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? "animate-spin" : ""}`} />
                <span>{pendingSyncCount}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label="Universal Search"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
            >
              <Search className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onSelectTab("voice")}
              aria-label="Voice Notes"
              className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                activeTab === "voice"
                  ? "bg-indigo-600 text-white"
                  : "bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
              }`}
            >
              <Mic className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onSelectTab("settings")}
              aria-label="Settings"
              className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                activeTab === "settings"
                  ? "bg-indigo-600 text-white"
                  : "bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
              }`}
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Scrollable Content */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 pb-28 sm:px-6 lg:px-8 lg:py-7 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="glass-bar safe-bottom fixed bottom-0 left-0 right-0 z-30 border-t px-2 pt-2 lg:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-5 gap-1">
          {NAV_ITEMS.filter((item) => item.mobileBar).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`flex flex-col items-center justify-center gap-1 rounded-2xl py-1.5 text-[11px] font-medium transition ${
                  active
                    ? "bg-[var(--accent-soft)] font-semibold text-indigo-600 dark:text-indigo-300"
                    : "text-[var(--text-muted)]"
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-2xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-xl lg:bottom-6 dark:bg-slate-100 dark:text-slate-900">
          {toast}
        </div>
      )}
    </div>
  );
}
