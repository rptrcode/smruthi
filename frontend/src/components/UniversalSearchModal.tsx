import { useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  BookOpen,
  CheckSquare,
  Flame,
  Mic,
  NotebookPen,
  Plus,
  Quote,
  Search,
  Settings,
  Sun,
  Terminal,
  X,
} from "lucide-react";
import { apiGet } from "../lib/apiClient";
import { useI18n, type MessageKey } from "../lib/i18n";
import type { SearchEntityType, SearchHit, SearchResponse } from "../types/api";
import { utcTimestampLocalLabel } from "../lib/journalTime";

export type CommandActionId =
  | "open_today"
  | "quick_capture"
  | "new_daily_note"
  | "open_tasks"
  | "open_habits"
  | "open_voice"
  | "open_settings";

interface UniversalSearchModalProps {
  open: boolean;
  onClose: () => void;
  onSelectHit: (hit: SearchHit) => void;
  onRunCommand?: (commandId: CommandActionId) => void;
}

const COMMAND_ITEMS: { id: CommandActionId; labelKey: MessageKey; icon: typeof Sun }[] = [
  { id: "open_today", labelKey: "cmd_open_today", icon: Sun },
  { id: "quick_capture", labelKey: "cmd_quick_capture", icon: Plus },
  { id: "new_daily_note", labelKey: "cmd_new_daily_note", icon: NotebookPen },
  { id: "open_tasks", labelKey: "cmd_open_tasks", icon: CheckSquare },
  { id: "open_habits", labelKey: "cmd_open_habits", icon: Flame },
  { id: "open_voice", labelKey: "cmd_open_voice", icon: Mic },
  { id: "open_settings", labelKey: "cmd_open_settings", icon: Settings },
];

const ENTITY_META: Record<SearchEntityType, { labelKey: MessageKey; icon: typeof NotebookPen; color: string }> = {
  journal: { labelKey: "search_entity_journal", icon: NotebookPen, color: "text-amber-500 bg-amber-500/15" },
  record: { labelKey: "search_entity_records", icon: Archive, color: "text-emerald-500 bg-emerald-500/15" },
  book: { labelKey: "search_entity_books", icon: BookOpen, color: "text-indigo-500 bg-indigo-500/15" },
  book_note: { labelKey: "search_entity_highlights", icon: Quote, color: "text-violet-500 bg-violet-500/15" },
  task: { labelKey: "search_entity_tasks", icon: CheckSquare, color: "text-sky-500 bg-sky-500/15" },
  habit: { labelKey: "search_entity_habits", icon: Flame, color: "text-rose-500 bg-rose-500/15" },
};

export function UniversalSearchModal({ open, onClose, onSelectHit, onRunCommand }: UniversalSearchModalProps) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<SearchResponse | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const trimmed = query.trim();
  const isCommandMode = !trimmed || trimmed.startsWith(">");
  const commandFilter = trimmed.startsWith(">") ? trimmed.slice(1).trim().toLowerCase() : "";
  const filteredCommands = useMemo(() => {
    if (!onRunCommand) return [];
    if (!commandFilter) return COMMAND_ITEMS;
    return COMMAND_ITEMS.filter((cmd) => {
      const label = t(cmd.labelKey).toLowerCase();
      return label.includes(commandFilter) || cmd.id.replace(/_/g, " ").includes(commandFilter);
    });
  }, [commandFilter, onRunCommand, t]);

  const flatHits: SearchHit[] = results
    ? (Object.values(results.groups).flat().filter(Boolean) as SearchHit[])
    : [];

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setResults(null);
    setActiveIndex(0);
    setTimeout(() => inputRef.current?.focus(), 20);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (isCommandMode) {
      setResults(null);
      setActiveIndex(0);
      return;
    }
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await apiGet<SearchResponse>(
          `/api/search?q=${encodeURIComponent(trimmed)}&limit=8`,
        );
        setResults(res);
        setActiveIndex(0);
      } catch {
        setResults(null);
      } finally {
        setLoading(false);
      }
    }, 180);
    return () => window.clearTimeout(timer);
  }, [trimmed, isCommandMode, open]);

  if (!open) return null;

  function handleKeyDown(ev: React.KeyboardEvent) {
    if (ev.key === "Escape") {
      onClose();
      return;
    }
    if (isCommandMode && filteredCommands.length > 0 && onRunCommand) {
      if (ev.key === "ArrowDown") {
        ev.preventDefault();
        setActiveIndex((prev) => (prev + 1) % filteredCommands.length);
      } else if (ev.key === "ArrowUp") {
        ev.preventDefault();
        setActiveIndex((prev) => (prev - 1 + filteredCommands.length) % filteredCommands.length);
      } else if (ev.key === "Enter" && filteredCommands[activeIndex]) {
        ev.preventDefault();
        onRunCommand(filteredCommands[activeIndex].id);
        onClose();
      }
      return;
    }
    if (ev.key === "ArrowDown" && flatHits.length > 0) {
      ev.preventDefault();
      setActiveIndex((prev) => (prev + 1) % flatHits.length);
    } else if (ev.key === "ArrowUp" && flatHits.length > 0) {
      ev.preventDefault();
      setActiveIndex((prev) => (prev - 1 + flatHits.length) % flatHits.length);
    } else if (ev.key === "Enter" && flatHits[activeIndex]) {
      ev.preventDefault();
      onSelectHit(flatHits[activeIndex]);
      onClose();
    }
  }

  let runningIdx = 0;

  return (
    <div
      className="motion-backdrop fixed inset-0 z-50 flex items-start justify-center bg-slate-950/60 p-4 pt-12 backdrop-blur-sm sm:pt-20"
      onClick={onClose}
    >
      <div
        className="motion-dialog surface-card flex max-h-[75vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-3 border-b border-[var(--border-subtle)] px-4 py-3.5">
          <Search className="h-5 w-5 text-[var(--text-muted)]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("search_all_placeholder")}
            className="w-full bg-transparent text-base outline-none placeholder:text-[var(--text-muted)]"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-3">
          {isCommandMode && onRunCommand && filteredCommands.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 px-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <Terminal className="h-3.5 w-3.5" />
                <span>{t("cmd_heading")}</span>
              </div>
              <div className="space-y-1">
                {filteredCommands.map((cmd, idx) => {
                  const Icon = cmd.icon;
                  const active = idx === activeIndex;
                  return (
                    <button
                      key={cmd.id}
                      type="button"
                      onClick={() => {
                        onRunCommand(cmd.id);
                        onClose();
                      }}
                      className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-sm font-medium transition ${
                        active
                          ? "bg-[var(--accent-soft)] text-[var(--accent-primary)]"
                          : "hover:bg-[var(--bg-subtle)]"
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{t(cmd.labelKey)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {!trimmed && (!onRunCommand || filteredCommands.length === 0) && (
            <div className="py-10 text-center text-sm text-[var(--text-muted)]">
              {t("search_hint")}
            </div>
          )}

          {loading && (
            <div className="py-8 text-center text-sm text-[var(--text-muted)]">{t("searching")}</div>
          )}

          {!loading && results && results.total === 0 && (
            <div className="py-10 text-center text-sm text-[var(--text-muted)]">
              {t("search_no_matches").replace("{query}", results.query)}
            </div>
          )}

          {!loading && results && results.total > 0 && (
            <div className="space-y-4">
              {(Object.entries(results.groups) as [SearchEntityType, SearchHit[]][]).map(
                ([type, hits]) => {
                  if (!hits || hits.length === 0) return null;
                  const meta = ENTITY_META[type];
                  const Icon = meta.icon;
                  return (
                    <div key={type}>
                      <div className="mb-1.5 flex items-center gap-2 px-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        <Icon className="h-3.5 w-3.5" />
                        <span>{t(meta.labelKey)}</span>
                      </div>
                      <div className="space-y-1">
                        {hits.map((hit) => {
                          const idx = runningIdx++;
                          const isSelected = idx === activeIndex;
                          return (
                            <button
                              key={`${hit.entity_type}-${hit.id}`}
                              type="button"
                              onMouseEnter={() => setActiveIndex(idx)}
                              onClick={() => {
                                onSelectHit(hit);
                                onClose();
                              }}
                              className={`flex w-full items-start justify-between gap-3 rounded-2xl px-3 py-2.5 text-left transition ${
                                isSelected
                                  ? "bg-[var(--accent-soft)] ring-1 ring-[var(--accent-primary)]"
                                  : "hover:bg-[var(--bg-subtle)]"
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-sm font-semibold">{hit.title || t("search_untitled")}</div>
                                {(hit.subtitle || hit.snippet) && (
                                  <div className="mt-0.5 line-clamp-1 text-xs text-[var(--text-muted)]">
                                    {hit.subtitle}
                                    {hit.subtitle && hit.snippet ? " · " : ""}
                                    {hit.snippet}
                                  </div>
                                )}
                              </div>
                              {hit.badge && (
                                <span
                                  className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${meta.color}`}
                                >
                                  {hit.entity_type === "journal" && hit.entry_at_utc
                                    ? utcTimestampLocalLabel(hit.entry_at_utc)
                                    : hit.badge}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                },
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
