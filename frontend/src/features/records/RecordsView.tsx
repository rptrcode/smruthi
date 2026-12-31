import { FormEvent, useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Archive,
  BellPlus,
  CalendarPlus,
  Edit3,
  FileText,
  HeartPulse,
  ImagePlus,
  Layers,
  MapPin,
  Package,
  Plus,
  Trash2,
  User,
  Wrench,
  X,
} from "lucide-react";
import { AuthPhoto } from "../../components/AuthPhoto";
import { FanOutControls, TopBarAction } from "../../components/FanOutContext";
import { IconTile } from "../../components/IconTile";
import { SubtopicStrip } from "../../components/SubtopicStrip";
import { apiDelete, apiGet, apiPost, apiPut, apiUpload } from "../../lib/apiClient";
import { useI18n, type MessageKey } from "../../lib/i18n";
import { downloadIcsEvent } from "../../lib/icsExport";
import type { Attachment, RecordItem, RecordsSummary, RecordType } from "../../types/api";

interface RecordsViewProps {
  openRecordId?: string | null;
  onClearOpenRecordId?: () => void;
  onCreateReminderTask: (record: RecordItem) => void;
  showToast: (msg: string) => void;
}

const RECORD_META: Record<RecordType, { label: string; icon: typeof Package; color: string; attrs: string[] }> = {
  item: { label: "Items", icon: Package, color: "bg-amber-500/15 text-amber-600 dark:text-amber-400", attrs: ["brand", "serial_number", "warranty_provider", "lent_to"] },
  document: { label: "Documents", icon: FileText, color: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-400", attrs: ["doc_number", "issuer", "holder"] },
  maintenance: { label: "Maintenance", icon: Wrench, color: "bg-sky-500/15 text-sky-600 dark:text-sky-400", attrs: ["asset", "service_center", "odometer_km"] },
  health: { label: "Health", icon: HeartPulse, color: "bg-rose-500/15 text-rose-600 dark:text-rose-400", attrs: ["doctor", "clinic", "prescription"] },
  person: { label: "People", icon: User, color: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400", attrs: ["relation", "phone", "gift_ideas"] },
  place: { label: "Places", icon: MapPin, color: "bg-violet-500/15 text-violet-600 dark:text-violet-400", attrs: ["city", "specialty", "must_try"] },
};

export function RecordsView({
  openRecordId,
  onClearOpenRecordId,
  onCreateReminderTask,
  showToast,
}: RecordsViewProps) {
  const { t } = useI18n();
  const [summary, setSummary] = useState<RecordsSummary | null>(null);
  const [records, setRecords] = useState<RecordItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedType, setSelectedType] = useState<string>("all");
  const viewMode = "grid" as "grid" | "table";
  const [detailRecord, setDetailRecord] = useState<RecordItem | null>(null);
  const [detailPhotos, setDetailPhotos] = useState<Attachment[]>([]);
  const [editingRecord, setEditingRecord] = useState<RecordItem | null | undefined>(undefined);

  // Editor state
  const [formType, setFormType] = useState<RecordType>("item");
  const [formTitle, setFormTitle] = useState("");
  const [formSubtitle, setFormSubtitle] = useState("");
  const [formStatus, setFormStatus] = useState("active");
  const [formLocation, setFormLocation] = useState("");
  const [formPrimaryDate, setFormPrimaryDate] = useState("");
  const [formExpiryDate, setFormExpiryDate] = useState("");
  const [formNotes, setFormNotes] = useState("");
  const [formTags, setFormTags] = useState("");
  const [formAttrs, setFormAttrs] = useState<Record<string, string>>({});

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (selectedType === "expiring") {
        params.set("expiring_within_days", "30");
      } else if (selectedType !== "all") {
        params.set("record_type", selectedType);
      }
      const qs = params.toString();

      const [sum, list] = await Promise.all([
        apiGet<RecordsSummary>("/api/records/summary?expiring_within_days=30"),
        apiGet<RecordItem[]>(`/api/records${qs ? `?${qs}` : ""}`),
      ]);
      setSummary(sum);
      setRecords(list);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load records");
    } finally {
      setLoading(false);
    }
  }, [selectedType, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!openRecordId || records.length === 0) return;
    const found = records.find((r) => r.id === openRecordId);
    if (found) {
      setDetailRecord(found);
      onClearOpenRecordId?.();
    }
  }, [openRecordId, records, onClearOpenRecordId]);

  useEffect(() => {
    if (!detailRecord) {
      setDetailPhotos([]);
      return;
    }
    apiGet<Attachment[]>(`/api/media?entity_type=record&entity_id=${encodeURIComponent(detailRecord.id)}`)
      .then(setDetailPhotos)
      .catch(() => setDetailPhotos([]));
  }, [detailRecord]);

  function openEditor(rec: RecordItem | null) {
    setEditingRecord(rec);
    setFormType(rec?.record_type || (selectedType !== "all" && selectedType !== "expiring" ? (selectedType as RecordType) : "item"));
    setFormTitle(rec?.title || "");
    setFormSubtitle(rec?.subtitle || "");
    setFormStatus(rec?.status || "active");
    setFormLocation(rec?.location_or_storage || "");
    setFormPrimaryDate(rec?.primary_date || "");
    setFormExpiryDate(rec?.expiry_or_next_date || "");
    setFormNotes(rec?.notes || "");
    setFormTags((rec?.tags || []).join(", "));
    setFormAttrs(rec?.attributes || {});
  }

  async function handleSave(ev: FormEvent) {
    ev.preventDefault();
    if (!formTitle.trim()) return;
    const payload = {
      record_type: formType,
      title: formTitle.trim(),
      subtitle: formSubtitle.trim(),
      status: formStatus.trim() || "active",
      location_or_storage: formLocation.trim(),
      primary_date: formPrimaryDate || null,
      expiry_or_next_date: formExpiryDate || null,
      notes: formNotes.trim(),
      tags: formTags.split(",").map((t) => t.trim().replace(/^#/, "")).filter(Boolean),
      attributes: formAttrs,
    };
    try {
      if (editingRecord) {
        await apiPut(`/api/records/${encodeURIComponent(editingRecord.id)}`, payload);
        showToast(t("records_updated"));
      } else {
        await apiPost("/api/records", payload);
        showToast(t("records_saved"));
      }
      setEditingRecord(undefined);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Save failed");
    }
  }

  async function handleDelete(rec: RecordItem) {
    if (!window.confirm(t("records_delete_confirm").replace("{title}", rec.title))) return;
    try {
      await apiDelete(`/api/records/${encodeURIComponent(rec.id)}`);
      setDetailRecord(null);
      showToast(t("records_deleted"));
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Delete failed");
    }
  }

  async function handleUploadPhoto(recordId: string, files: FileList | null) {
    if (!files || files.length === 0) return;
    try {
      for (const file of Array.from(files)) {
        const fd = new FormData();
        fd.append("file", file);
        fd.append("entity_type", "record");
        fd.append("entity_id", recordId);
        await apiUpload("/api/media/upload", fd);
      }
      const refreshed = await apiGet<Attachment[]>(`/api/media?entity_type=record&entity_id=${encodeURIComponent(recordId)}`);
      setDetailPhotos(refreshed);
      showToast(t("records_photo_attached"));
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Upload failed");
    }
  }

  const recordTypeLabel = (type: RecordType): string => {
    const map: Record<RecordType, MessageKey> = {
      item: "records_type_item",
      document: "records_type_document",
      maintenance: "records_type_maintenance",
      health: "records_type_health",
      person: "records_type_person",
      place: "records_type_place",
    };
    return t(map[type]);
  };

  return (
    <div className="space-y-3.5 sm:space-y-5">
      <TopBarAction>
        <IconTile
          icon={Plus}
          label={t("records_new")}
          tone="accent"
          showLabel={false}
          className="!h-10 !w-10"
          onClick={() => {
            openEditor(null);
          }}
        />
      </TopBarAction>

      <FanOutControls>
        <SubtopicStrip label={t("nav_records")}>
          <IconTile
            icon={Layers}
            label={t("records_all")}
            size="sm"
            active={selectedType === "all"}
            badge={summary?.total}
            onClick={() => {
              setSelectedType("all");
            }}
          />
          <IconTile
            icon={AlertTriangle}
            label={t("records_expiring")}
            size="sm"
            tone="warm"
            active={selectedType === "expiring"}
            badge={summary?.expiring_soon}
            onClick={() => {
              setSelectedType("expiring");
            }}
          />
          {(Object.entries(RECORD_META) as [RecordType, (typeof RECORD_META)[RecordType]][]).map(([type, meta]) => (
            <IconTile
              key={type}
              icon={meta.icon}
              label={recordTypeLabel(type)}
              size="sm"
              active={selectedType === type}
              badge={summary?.by_type?.[type]}
              onClick={() => {
                setSelectedType(type);
              }}
            />
          ))}
        </SubtopicStrip>
      </FanOutControls>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="surface-card h-36 animate-pulse rounded-3xl" />
          ))}
        </div>
      ) : records.length === 0 ? (
        <div className="surface-card flex flex-col items-center justify-center rounded-3xl px-6 py-16 text-center">
          <Archive className="h-10 w-10 text-emerald-400" />
          <h2 className="mt-3 text-lg font-semibold">{t("records_empty_title")}</h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">{t("records_empty_desc")}</p>
        </div>
      ) : viewMode === "table" ? (
        <div className="surface-card overflow-hidden rounded-3xl">
          <table className="w-full table-fixed text-left text-sm">
            <thead className="border-b border-[var(--border-subtle)] text-xs uppercase text-[var(--text-muted)]">
              <tr>
                <th className="px-5 py-3.5">{t("records_column_title")}</th>
                <th className="px-4 py-3.5">{t("records_column_type")}</th>
                <th className="px-4 py-3.5">{t("records_column_location")}</th>
                <th className="px-4 py-3.5">{t("records_column_next_expiry")}</th>
                <th className="px-4 py-3.5">{t("records_column_status")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {records.map((rec) => (
                <tr key={rec.id} onClick={() => setDetailRecord(rec)} className="cursor-pointer hover:bg-[var(--bg-subtle)]/70">
                  <td className="px-5 py-3 font-semibold">{rec.title}</td>
                  <td className="px-4 py-3 text-xs">{recordTypeLabel(rec.record_type)}</td>
                  <td className="px-4 py-3 text-xs text-[var(--text-muted)]">{rec.location_or_storage || "—"}</td>
                  <td className="px-4 py-3 text-xs">{rec.expiry_or_next_date || "—"}</td>
                  <td className="px-4 py-3 text-xs">{rec.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {records.map((rec) => {
            const meta = RECORD_META[rec.record_type];
            const Icon = meta.icon;
            return (
              <article
                key={rec.id}
                onClick={() => setDetailRecord(rec)}
                className="surface-card group cursor-pointer rounded-3xl p-5 transition hover:-translate-y-0.5 hover:border-[var(--accent-primary)]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${meta.color}`}>
                    <Icon className="h-3.5 w-3.5" />
                    {recordTypeLabel(rec.record_type)}
                  </span>
                  <span className="rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                    {rec.status}
                  </span>
                </div>
                <h3 className="mt-3 text-base font-bold group-hover:text-[var(--accent-primary)]">{rec.title}</h3>
                {rec.subtitle && <p className="mt-0.5 text-xs text-[var(--text-muted)]">{rec.subtitle}</p>}
                <div className="mt-3 space-y-1 text-xs text-[var(--text-secondary)]">
                    {rec.location_or_storage && <div>{t("records_storage_label")}: {rec.location_or_storage}</div>}
                  {rec.expiry_or_next_date && (
                    <div className="font-medium text-amber-600 dark:text-amber-400">{t("records_due_expiry_label")}: {rec.expiry_or_next_date}</div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Detail Modal */}
      {detailRecord && (
        <div
          className="motion-backdrop fixed inset-0 z-50 flex items-end justify-center bg-slate-950/65 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setDetailRecord(null)}
        >
          <div
            className="motion-sheet surface-card flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-[var(--border-subtle)] px-6 py-4">
              <div>
                <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${RECORD_META[detailRecord.record_type].color}`}>
                  {recordTypeLabel(detailRecord.record_type)}
                </span>
                <h2 className="mt-1.5 text-xl font-bold">{detailRecord.title}</h2>
                {detailRecord.subtitle && <p className="text-sm text-[var(--text-muted)]">{detailRecord.subtitle}</p>}
              </div>
              <button type="button" onClick={() => setDetailRecord(null)} className="rounded-xl p-1.5 hover:bg-[var(--bg-subtle)]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-4 overflow-y-auto px-6 py-5 text-sm">
              <dl className="grid grid-cols-2 gap-3 rounded-2xl bg-[var(--bg-subtle)]/70 p-4 text-xs">
                <div><dt className="text-[var(--text-muted)]">{t("records_status")}</dt><dd className="font-semibold">{detailRecord.status}</dd></div>
                <div><dt className="text-[var(--text-muted)]">{t("records_location_storage")}</dt><dd className="font-semibold">{detailRecord.location_or_storage || "—"}</dd></div>
                <div><dt className="text-[var(--text-muted)]">{t("records_primary_date")}</dt><dd className="font-semibold">{detailRecord.primary_date || "—"}</dd></div>
                <div><dt className="text-[var(--text-muted)]">{t("records_expiry_next_due")}</dt><dd className="font-semibold">{detailRecord.expiry_or_next_date || "—"}</dd></div>
              </dl>
              {Object.keys(detailRecord.attributes).length > 0 && (
                <div className="space-y-1">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">{t("records_details")}</h3>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {Object.entries(detailRecord.attributes).map(([k, v]) => (
                      <div key={k} className="rounded-xl border border-[var(--border-subtle)] px-3 py-2">
                        <span className="text-[var(--text-muted)]">{k}: </span>
                        <span className="font-semibold">{v}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {detailRecord.notes && <p className="selectable-content whitespace-pre-wrap text-[var(--text-secondary)]">{detailRecord.notes}</p>}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">{t("records_scans_photos")} ({detailPhotos.length})</h3>
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-semibold">
                    <ImagePlus className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                    <span>{t("records_upload")}</span>
                    <input type="file" accept="image/*" multiple onChange={(e) => handleUploadPhoto(detailRecord.id, e.target.files)} className="hidden" />
                  </label>
                </div>
                {detailPhotos.length > 0 && (
                  <div className="grid grid-cols-3 gap-2">
                    {detailPhotos.map((p) => (
                      <AuthPhoto
                        key={p.id}
                        src={`/api/media/${encodeURIComponent(p.id)}/thumbnail?size=256`}
                        alt={p.original_filename}
                        className="aspect-square w-full rounded-2xl object-cover"
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] px-6 py-3.5">
              <button
                type="button"
                onClick={() => handleDelete(detailRecord)}
                className="inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold text-red-500 hover:bg-red-500/10"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {t("books_delete")}
              </button>
              <div className="flex items-center gap-2">
                {(detailRecord.expiry_or_next_date || detailRecord.primary_date) && (
                  <button
                    type="button"
                    onClick={() => {
                      downloadIcsEvent({
                        uid: `record-${detailRecord.id}`,
                        title: `${detailRecord.title} (${recordTypeLabel(detailRecord.record_type)})`,
                        description: detailRecord.notes || detailRecord.subtitle,
                        date: (detailRecord.expiry_or_next_date || detailRecord.primary_date)!,
                      });
                      showToast(t("tasks_calendar_invite_downloaded"));
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] px-3 py-2 text-xs font-semibold"
                  >
                    <CalendarPlus className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                    .ics
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onCreateReminderTask(detailRecord);
                    setDetailRecord(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] px-3.5 py-2 text-xs font-semibold"
                >
                  <BellPlus className="h-3.5 w-3.5 text-amber-500" />
                  {t("records_reminder_task")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const r = detailRecord;
                    setDetailRecord(null);
                    openEditor(r);
                  }}
                  className="btn-accent inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  {t("books_edit")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Editor Modal */}
      {editingRecord !== undefined && (
        <div
          className="motion-backdrop fixed inset-0 z-50 flex items-end justify-center bg-slate-950/65 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setEditingRecord(undefined)}
        >
          <div
            className="motion-sheet surface-card flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-6 py-4">
              <h2 className="text-lg font-bold">{editingRecord ? t("records_edit_title") : t("records_new_title")}</h2>
              <button type="button" onClick={() => setEditingRecord(undefined)} className="rounded-xl p-1.5 hover:bg-[var(--bg-subtle)]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-3.5 overflow-y-auto px-6 py-5">
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={formType}
                  onChange={(e) => setFormType(e.target.value as RecordType)}
                  className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2 text-sm"
                >
                  {(Object.entries(RECORD_META) as [RecordType, (typeof RECORD_META)[RecordType]][]).map(([k, m]) => (
                    <option key={k} value={k}>
                      {m.label}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={formStatus}
                  onChange={(e) => setFormStatus(e.target.value)}
                  placeholder={t("records_status_placeholder")}
                  className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2 text-sm"
                />
              </div>
              <input
                type="text"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder={t("records_title_placeholder")}
                required
                className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 py-2.5 text-sm font-semibold"
              />
              <input
                type="text"
                value={formSubtitle}
                onChange={(e) => setFormSubtitle(e.target.value)}
                placeholder={t("records_subtitle_placeholder")}
                className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3.5 py-2 text-sm"
              />
              <input
                type="text"
                value={formLocation}
                onChange={(e) => setFormLocation(e.target.value)}
                placeholder={t("records_storage_placeholder")}
                className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3.5 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1 text-xs">
                  <span className="font-semibold text-[var(--text-muted)]">{t("records_primary_date")}</span>
                  <input type="date" value={formPrimaryDate} onChange={(e) => setFormPrimaryDate(e.target.value)} className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2 text-sm" />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="font-semibold text-[var(--text-muted)]">{t("records_expiry_next_due")}</span>
                  <input type="date" value={formExpiryDate} onChange={(e) => setFormExpiryDate(e.target.value)} className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2 text-sm" />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {RECORD_META[formType].attrs.map((attrKey) => (
                  <input
                    key={attrKey}
                    type="text"
                    value={formAttrs[attrKey] || ""}
                    onChange={(e) => setFormAttrs((prev) => ({ ...prev, [attrKey]: e.target.value }))}
                    placeholder={attrKey.replaceAll("_", " ")}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs"
                  />
                ))}
              </div>
              <textarea
                rows={3}
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                placeholder={t("records_notes_placeholder")}
                className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 py-2 text-sm"
              />
              <input
                type="text"
                value={formTags}
                onChange={(e) => setFormTags(e.target.value)}
                placeholder={t("records_tags_placeholder")}
                className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3.5 py-2 text-sm"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditingRecord(undefined)} className="rounded-xl border border-[var(--border-strong)] px-4 py-2 text-sm">{t("books_cancel")}</button>
                <button type="submit" className="btn-accent rounded-xl px-5 py-2 text-sm font-semibold">{t("records_save")}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
