import { FormEvent, useState } from "react";
import { Pencil, Plus, Tag, Trash2, X } from "lucide-react";
import { apiDelete, apiPost, apiPut } from "../../lib/apiClient";
import { useI18n } from "../../lib/i18n";
import type { JournalTag } from "../../types/api";
import { JournalTagChip } from "./JournalTagChip";

function pickerColor(color: string | null): string {
  if (!color) return "#2563eb";
  const raw = color.startsWith("#") ? color.slice(1) : color;
  return `#${raw.length === 8 ? raw.slice(2) : raw}`;
}

export function JournalTagManagerModal({
  tags,
  onClose,
  onChanged,
  showToast,
}: {
  tags: JournalTag[];
  onClose: () => void;
  onChanged: () => void;
  showToast: (message: string) => void;
}) {
  const { t } = useI18n();
  const [name, setName] = useState("");
  const [kind, setKind] = useState<"tag" | "tracker">("tag");
  const [colorEnabled, setColorEnabled] = useState(false);
  const [color, setColor] = useState("#2563eb");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editColorEnabled, setEditColorEnabled] = useState(false);
  const [editColor, setEditColor] = useState("#2563eb");
  const [saving, setSaving] = useState(false);

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      await apiPost<JournalTag>("/api/journal/tags", {
        name: name.trim(),
        kind,
        color: kind === "tag" && colorEnabled ? color.toUpperCase() : null,
      });
      setName("");
      setColorEnabled(false);
      showToast(t("journal_tag_created"));
      onChanged();
    } catch (error) {
      showToast(error instanceof Error ? error.message : t("journal_tag_save_failed"));
    } finally {
      setSaving(false);
    }
  }

  function beginEdit(tag: JournalTag) {
    setEditingId(tag.id);
    setEditName(tag.name);
    setEditColorEnabled(Boolean(tag.color));
    setEditColor(pickerColor(tag.color));
  }

  async function saveEdit(tag: JournalTag) {
    setSaving(true);
    try {
      await apiPut<JournalTag>(`/api/journal/tags/${encodeURIComponent(tag.id)}`, {
        name: editName.trim(),
        color: tag.kind === "tag" && editColorEnabled ? editColor.toUpperCase() : null,
      });
      setEditingId(null);
      showToast(t("journal_tag_saved"));
      onChanged();
    } catch (error) {
      showToast(error instanceof Error ? error.message : t("journal_tag_save_failed"));
    } finally {
      setSaving(false);
    }
  }

  async function deleteTag(tag: JournalTag) {
    if (!window.confirm(t("journal_tag_delete_confirm"))) return;
    setSaving(true);
    try {
      await apiDelete(`/api/journal/tags/${encodeURIComponent(tag.id)}`);
      showToast(t("journal_tag_deleted"));
      onChanged();
    } catch (error) {
      showToast(error instanceof Error ? error.message : t("journal_tag_delete_failed"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="motion-backdrop fixed inset-0 z-[60] flex items-end justify-center bg-slate-950/65 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="journal-tag-manager-title"
        className="motion-sheet surface-card flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl shadow-2xl sm:rounded-3xl"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
          <h2 id="journal-tag-manager-title" className="flex items-center gap-2 text-lg font-bold">
            <Tag className="h-5 w-5 text-[var(--accent-primary)]" />
            {t("journal_manage_tags")}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("global_close")}
            className="rounded-xl p-2 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="space-y-5 overflow-y-auto p-4 sm:p-5">
          <form onSubmit={handleCreate} className="space-y-3 rounded-2xl border border-[var(--border-subtle)] p-3.5">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[var(--text-muted)]">{t("journal_tag_name")}</span>
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
                maxLength={64}
                className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2.5 text-sm"
              />
            </label>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[var(--text-muted)]">{t("journal_tag_kind")}</span>
                <select
                  value={kind}
                  onChange={(event) => setKind(event.target.value as "tag" | "tracker")}
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2.5 text-sm"
                >
                  <option value="tag">{t("journal_tag_type_tag")}</option>
                  <option value="tracker">{t("journal_tag_type_tracker")}</option>
                </select>
              </label>
              {kind === "tag" && (
                <label className="flex items-center gap-2 self-end rounded-xl border border-[var(--border-subtle)] px-3 py-2.5 text-sm">
                  <input
                    type="checkbox"
                    checked={colorEnabled}
                    onChange={(event) => setColorEnabled(event.target.checked)}
                    className="h-4 w-4 accent-[var(--accent-primary)]"
                  />
                  <span className="flex-1 text-[var(--text-secondary)]">{t("journal_tag_use_color")}</span>
                  <input
                    type="color"
                    value={color}
                    disabled={!colorEnabled}
                    onChange={(event) => setColor(event.target.value)}
                    aria-label={t("journal_tag_color")}
                    className="h-8 w-10 cursor-pointer rounded border-0 bg-transparent disabled:opacity-50"
                  />
                </label>
              )}
            </div>
            <button
              type="submit"
              disabled={saving || !name.trim()}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-3.5 text-sm font-semibold text-white disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              {saving ? t("global_saving") : t("journal_tag_add")}
            </button>
          </form>

          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              {t("journal_tag_definitions")} ({tags.length})
            </h3>
            {tags.length === 0 ? (
              <p className="rounded-xl bg-[var(--bg-subtle)] p-3 text-sm text-[var(--text-muted)]">
                {t("journal_tag_empty")}
              </p>
            ) : (
              <ul className="space-y-2">
                {tags.map((tag) => (
                  <li key={tag.id} className="rounded-xl border border-[var(--border-subtle)] p-3">
                    {editingId === tag.id ? (
                      <div className="space-y-3">
                        <input
                          value={editName}
                          onChange={(event) => setEditName(event.target.value)}
                          required
                          maxLength={64}
                          aria-label={t("journal_tag_name")}
                          className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2 text-sm"
                        />
                        {tag.kind === "tag" && (
                          <label className="flex items-center gap-2 text-sm">
                            <input
                              type="checkbox"
                              checked={editColorEnabled}
                              onChange={(event) => setEditColorEnabled(event.target.checked)}
                            />
                            {t("journal_tag_use_color")}
                            <input
                              type="color"
                              value={editColor}
                              disabled={!editColorEnabled}
                              onChange={(event) => setEditColor(event.target.value)}
                              aria-label={t("journal_tag_color")}
                              className="ml-auto h-8 w-10 cursor-pointer rounded border-0 bg-transparent"
                            />
                          </label>
                        )}
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="min-h-10 rounded-lg border border-[var(--border-subtle)] px-3 text-sm"
                          >
                            {t("global_cancel")}
                          </button>
                          <button
                            type="button"
                            disabled={saving || !editName.trim()}
                            onClick={() => void saveEdit(tag)}
                            className="min-h-10 rounded-lg bg-[var(--accent-primary)] px-3 text-sm font-semibold text-white disabled:opacity-50"
                          >
                            {t("global_save_changes")}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <JournalTagChip name={tag.name} definition={tag} />
                        <span className="text-[11px] text-[var(--text-muted)]">
                          {tag.kind === "tracker" ? t("journal_tag_type_tracker") : t("journal_tag_type_tag")}
                        </span>
                        <div className="ml-auto flex gap-1">
                          <button
                            type="button"
                            onClick={() => beginEdit(tag)}
                            aria-label={`${t("journal_tag_edit")} ${tag.name}`}
                            className="rounded-lg p-2 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteTag(tag)}
                            aria-label={`${t("journal_tag_delete")} ${tag.name}`}
                            className="rounded-lg p-2 text-red-500 hover:bg-red-500/10"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
