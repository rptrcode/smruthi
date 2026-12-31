import { useMemo, useState } from "react";
import { ArrowLeft, BarChart3, CloudSun, Settings2, Tag } from "lucide-react";
import { AuthPhoto } from "../../components/AuthPhoto";
import { useI18n } from "../../lib/i18n";
import type { Attachment, JournalEntry, JournalTag } from "../../types/api";
import { journalEntryLocalDate } from "../../lib/journalTime";
import { JournalTagChip } from "./JournalTagChip";
import { JournalWeatherBadge } from "./JournalWeatherBadge";

type FeatureView = "tags" | "trackers" | "weather";

export function JournalFeatureViews({
  view,
  entries,
  tagDefinitions,
  photosByEntryId,
  onOpenEntry,
  onManageTags,
}: {
  view: FeatureView;
  entries: JournalEntry[];
  tagDefinitions: JournalTag[];
  photosByEntryId: Record<string, Attachment[]>;
  onOpenEntry: (entry: JournalEntry) => void;
  onManageTags: () => void;
}) {
  const { t } = useI18n();
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const tags = tagDefinitions.filter((definition) => definition.kind === "tag");
  const trackers = tagDefinitions.filter((definition) => definition.kind === "tracker");
  const weatherEntries = entries.filter((entry) => entry.weather);
  const selectedDefinition = tags.find((tag) => tag.id === selectedTag);
  const selectedEntries = useMemo(
    () => selectedDefinition
      ? entries.filter((entry) => entry.tags.some((name) => name.toLocaleLowerCase() === selectedDefinition.name.toLocaleLowerCase()))
      : [],
    [entries, selectedDefinition],
  );

  if (view === "tags") {
    return (
      <section className="surface-card rounded-3xl p-4 sm:p-5">
        <header className="mb-4 flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-base font-bold text-[var(--text-primary)]">
            {selectedDefinition ? (
              <button type="button" onClick={() => setSelectedTag(null)} aria-label={t("journal_view_tags")} className="rounded-lg p-1 hover:bg-[var(--bg-subtle)]">
                <ArrowLeft className="h-4 w-4" />
              </button>
            ) : <Tag className="h-4 w-4 text-[var(--accent-primary)]" />}
            {selectedDefinition?.name ?? t("journal_view_tags")}
          </h2>
          <button
            type="button"
            onClick={onManageTags}
            aria-label={t("journal_manage_tags")}
            title={t("journal_manage_tags")}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] sm:h-auto sm:w-auto sm:px-3 sm:py-2"
          >
            <Settings2 className="h-4 w-4 sm:hidden" />
            <span className="hidden sm:inline">{t("journal_manage_tags")}</span>
          </button>
        </header>
        {selectedDefinition ? (
          <EntryRows
            entries={selectedEntries}
            photosByEntryId={photosByEntryId}
            onOpenEntry={onOpenEntry}
            emptyLabel={t("journal_feature_empty")}
          />
        ) : tags.length ? (
          <div className="flex flex-wrap gap-2">
            {tags.map((tag) => {
              const count = entries.filter((entry) => entry.tags.some((name) => name.toLocaleLowerCase() === tag.name.toLocaleLowerCase())).length;
              return (
                <button
                  key={tag.id}
                  type="button"
                  aria-label={`${tag.name}, ${count} ${t("journal_view_entries")}`}
                  onClick={() => setSelectedTag(tag.id)}
                  className="shrink-0 rounded-full text-left transition hover:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)]"
                >
                  <JournalTagChip name={tag.name} definition={tag} count={count} />
                </button>
              );
            })}
          </div>
        ) : <EmptyFeature label={t("journal_feature_empty")} />}
      </section>
    );
  }

  if (view === "trackers") {
    return (
      <section className="surface-card rounded-3xl p-4 sm:p-5">
        <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-[var(--text-primary)]">
          <BarChart3 className="h-4 w-4 text-[var(--accent-primary)]" />{t("journal_view_trackers")}
        </h2>
        {trackers.length ? (
          <div className="space-y-3">
            {trackers.map((tracker) => {
              const values = entries.flatMap((entry) => {
                const value = entry.tracker_values.find((item) => item.tag_id === tracker.id);
                return value ? [{ entry, value: value.value }] : [];
              });
              return (
                <section key={tracker.id} className="rounded-2xl border border-[var(--border-subtle)] p-3">
                  <header className="mb-2 flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--text-primary)]">{tracker.name}</span>
                    <span className="text-xs text-[var(--text-muted)]">{values.length} {t("journal_view_entries")}</span>
                  </header>
                  {values.length ? (
                    <div className="divide-y divide-[var(--border-subtle)]">
                      {values.map(({ entry, value }) => (
                        <button key={entry.id} type="button" onClick={() => onOpenEntry(entry)} className="flex w-full items-center justify-between gap-3 py-2 text-left hover:text-[var(--accent-primary)]">
                          <span className="min-w-0 truncate text-sm">{journalEntryLocalDate(entry)} · {entry.title || t("calendar_untitled_entry")}</span>
                          <span className="shrink-0 rounded-lg bg-[var(--accent-soft)] px-2 py-1 text-sm font-bold text-[var(--accent-primary)]">{value}</span>
                        </button>
                      ))}
                    </div>
                  ) : <p className="py-2 text-sm text-[var(--text-muted)]">{t("journal_feature_empty")}</p>}
                </section>
              );
            })}
          </div>
        ) : <EmptyFeature label={t("journal_feature_empty")} />}
      </section>
    );
  }

  return (
    <section className="surface-card rounded-3xl p-4 sm:p-5">
      <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-[var(--text-primary)]">
        <CloudSun className="h-4 w-4 text-[var(--accent-primary)]" />{t("journal_view_weather")}
      </h2>
      {weatherEntries.length ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {weatherEntries.map((entry) => (
            <button key={entry.id} type="button" onClick={() => onOpenEntry(entry)} className="rounded-2xl border border-[var(--border-subtle)] p-3 text-left hover:border-[var(--accent-primary)]">
              <span className="block truncate text-sm font-semibold text-[var(--text-primary)]">{entry.title || t("calendar_untitled_entry")}</span>
              <span className="mt-0.5 block text-xs text-[var(--text-muted)]">{journalEntryLocalDate(entry)}</span>
              {entry.weather && <JournalWeatherBadge weather={entry.weather} label={t("journal_weather")} />}
            </button>
          ))}
        </div>
      ) : <EmptyFeature label={t("journal_feature_empty")} />}
    </section>
  );
}

function EntryRows({
  entries,
  photosByEntryId,
  onOpenEntry,
  emptyLabel,
}: {
  entries: JournalEntry[];
  photosByEntryId: Record<string, Attachment[]>;
  onOpenEntry: (entry: JournalEntry) => void;
  emptyLabel: string;
}) {
  const { t } = useI18n();
  if (!entries.length) return <EmptyFeature label={emptyLabel} />;
  return (
    <div className="divide-y divide-[var(--border-subtle)]">
      {entries.map((entry) => (
        <button key={entry.id} type="button" onClick={() => onOpenEntry(entry)} className="flex w-full items-center gap-3 py-3 text-left hover:text-[var(--accent-primary)]">
          <div className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{entry.title || t("calendar_untitled_entry")}</span>
            <span className="mt-0.5 block text-xs text-[var(--text-muted)]">{journalEntryLocalDate(entry)}</span>
          </div>
          {(photosByEntryId[entry.id] || []).slice(0, 3).map((photo) => (
            <AuthPhoto
              key={photo.id}
              src={`/api/media/${encodeURIComponent(photo.id)}/thumbnail?size=128`}
              alt={photo.original_filename}
              className="h-12 w-12 shrink-0 rounded-xl object-cover"
            />
          ))}
        </button>
      ))}
    </div>
  );
}

function EmptyFeature({ label }: { label: string }) {
  return <p className="rounded-2xl bg-[var(--bg-subtle)] px-4 py-10 text-center text-sm text-[var(--text-muted)]">{label}</p>;
}
