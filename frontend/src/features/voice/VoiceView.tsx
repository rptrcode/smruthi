import { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckSquare,
  Mic,
  NotebookPen,
  Play,
  RefreshCw,
  Save,
  Square,
  Trash2,
  Upload,
} from "lucide-react";
import { FanOutControls, TopBarAction, useFanOut } from "../../components/FanOutContext";
import { IconTile } from "../../components/IconTile";
import { apiDelete, apiFetchBlobUrl, apiGet, apiPost, apiPut, apiUpload } from "../../lib/apiClient";
import { useI18n } from "../../lib/i18n";
import type { VoiceNote } from "../../types/api";

interface VoiceViewProps {
  showToast: (msg: string) => void;
}

export function VoiceView({ showToast }: VoiceViewProps) {
  const { t, showIconLabels } = useI18n();
  const { closeFanOut } = useFanOut();
  const [notes, setNotes] = useState<VoiceNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [audioUrls, setAudioUrls] = useState<Record<string, string>>({});

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const secondsRef = useRef(0);

  const loadNotes = useCallback(async () => {
    try {
      const list = await apiGet<VoiceNote[]>("/api/voice-notes");
      setNotes(list);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load voice notes");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadNotes();
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [loadNotes]);

  const hasActiveTranscription = notes.some(
    (n) => n.status === "pending" || n.status === "processing"
  );

  useEffect(() => {
    if (!hasActiveTranscription) return;
    const pollId = window.setInterval(() => {
      void loadNotes();
    }, 2500);
    return () => window.clearInterval(pollId);
  }, [hasActiveTranscription, loadNotes]);

  async function uploadAudioFile(file: File | Blob, filename: string, durationSec?: number) {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file, filename);
      if (durationSec !== undefined) fd.append("duration_seconds", String(durationSec));
      await apiUpload("/api/voice-notes", fd);
      showToast(t("voice_uploaded_local"));
      await loadNotes();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function startRecording() {
    if (!navigator.mediaDevices?.getUserMedia) {
      showToast(t("voice_https_required"));
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      secondsRef.current = 0;
      setSeconds(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (timerRef.current) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        const mimeType = recorder.mimeType || "audio/webm";
        const ext = mimeType.includes("mp4")
          ? "mp4"
          : mimeType.includes("ogg")
            ? "ogg"
            : "webm";
        const blob = new Blob(chunksRef.current, { type: mimeType });
        void uploadAudioFile(blob, `voice-${Date.now()}.${ext}`, secondsRef.current);
      };

      recorder.start();
      recorderRef.current = recorder;
      setRecording(true);
      timerRef.current = window.setInterval(() => {
        secondsRef.current += 1;
        setSeconds(secondsRef.current);
      }, 1000);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Microphone permission denied");
    }
  }

  function stopRecording() {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    setRecording(false);
  }

  async function loadAudioPlayer(note: VoiceNote) {
    if (audioUrls[note.id]) return;
    const url = await apiFetchBlobUrl(note.audio_url);
    if (url) setAudioUrls((prev) => ({ ...prev, [note.id]: url }));
    else showToast(t("voice_stream_failed"));
  }

  async function handleSaveTranscript(note: VoiceNote) {
    try {
      const value = drafts[note.id] ?? note.effective_transcript;
      await apiPut(`/api/voice-notes/${encodeURIComponent(note.id)}`, {
        edited_transcript: value,
      });
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[note.id];
        return next;
      });
      showToast(t("voice_transcript_saved"));
      await loadNotes();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Save failed");
    }
  }

  async function handleRetry(noteId: string) {
    try {
      await apiPost(`/api/voice-notes/${encodeURIComponent(noteId)}/retry`, {});
      showToast(t("voice_retry_queued"));
      await loadNotes();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Retry failed");
    }
  }

  async function handlePromote(noteId: string, target: "journal" | "task") {
    try {
      if (target === "journal") {
        await apiPost(`/api/voice-notes/${encodeURIComponent(noteId)}/to-journal`, {
          journal_id: "daily",
          tags: ["voice"],
        });
        showToast(t("voice_promoted_journal"));
      } else {
        await apiPost(`/api/voice-notes/${encodeURIComponent(noteId)}/to-task`, { priority: 4 });
        showToast(t("voice_promoted_task"));
      }
      await loadNotes();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Promotion failed");
    }
  }

  async function handleDelete(noteId: string) {
    if (!window.confirm(t("voice_delete_confirm"))) return;
    try {
      await apiDelete(`/api/voice-notes/${encodeURIComponent(noteId)}`);
      setNotes((prev) => prev.filter((n) => n.id !== noteId));
      showToast(t("voice_deleted"));
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Delete failed");
    }
  }

  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");

  return (
    <div className="space-y-3.5 sm:space-y-5">
      <TopBarAction>
        {recording ? (
          <button
            type="button"
            onClick={stopRecording}
            aria-label={t("voice_stop")}
            title={t("voice_stop")}
            className="inline-flex h-10 items-center gap-1 rounded-xl bg-rose-600 px-2.5 text-xs font-bold text-white shadow-md animate-pulse"
          >
            <Square className="h-4 w-4 fill-current" />
            <span>{mm}:{ss}</span>
          </button>
        ) : (
          <IconTile
            icon={Mic}
            label={t("voice_record")}
            tone="danger"
            showLabel={false}
            className="!h-10 !w-10"
            disabled={uploading}
            onClick={() => {
              closeFanOut();
              void startRecording();
            }}
          />
        )}
      </TopBarAction>

      <FanOutControls>
        <div className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap sm:justify-center">
          {recording ? (
            <button
              type="button"
              onClick={() => {
                stopRecording();
                closeFanOut();
              }}
              aria-label={t("voice_stop")}
              title={t("voice_stop")}
              className="inline-flex min-h-[3.35rem] items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-3.5 text-sm font-semibold text-white shadow-lg shadow-rose-500/30 animate-pulse"
            >
              <Square className="h-5 w-5 fill-current" />
              <span>{mm}:{ss}</span>
            </button>
          ) : (
            <IconTile
              icon={Mic}
              label={t("voice_record")}
              tone="danger"
              disabled={uploading}
              onClick={() => {
                closeFanOut();
                void startRecording();
              }}
            />
          )}

          <label
            title={t("voice_upload")}
            aria-label={t("voice_upload")}
            className={`inline-flex cursor-pointer flex-col items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/80 text-[var(--text-secondary)] transition hover:border-[var(--accent-primary)] active:scale-95 ${
              showIconLabels ? "min-h-[3.35rem] gap-0.5 px-3 py-1.5 sm:min-w-[4.5rem]" : "h-11 w-11"
            }`}
          >
            <Upload className={showIconLabels ? "h-5 w-5" : "h-[22px] w-[22px]"} />
            {showIconLabels ? (
              <span className="max-w-full truncate text-[10px] font-semibold leading-tight">
                {t("voice_upload")}
              </span>
            ) : (
              <span className="sr-only">{t("voice_upload")}</span>
            )}
            <input
              type="file"
              accept="audio/*"
              disabled={uploading}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) {
                  closeFanOut();
                  void uploadAudioFile(f, f.name);
                }
              }}
              className="hidden"
            />
          </label>
        </div>
      </FanOutControls>

      {/* Voice Note Cards */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <div key={i} className="surface-card h-36 animate-pulse rounded-3xl" />
          ))}
        </div>
      ) : notes.length === 0 ? (
        <div className="surface-card flex flex-col items-center justify-center rounded-3xl px-6 py-16 text-center">
          <Mic className="h-10 w-10 text-rose-400" />
          <h2 className="mt-3 text-lg font-semibold">{t("voice_empty_title")}</h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">{t("voice_empty_desc")}</p>
        </div>
      ) : (
        <div className="space-y-4">
          {notes.map((note) => (
            <article key={note.id} className="surface-card rounded-3xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase ${
                      note.status === "ready"
                        ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                        : note.status === "failed"
                          ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                          : "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                    }`}
                  >
                    {note.status}
                  </span>
                  <span className="text-xs font-medium text-[var(--text-muted)]">{note.original_filename}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  {note.status === "failed" && (
                    <button
                      type="button"
                      onClick={() => void handleRetry(note.id)}
                      className="inline-flex items-center gap-1 rounded-xl bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-semibold"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      {t("voice_retry")}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleDelete(note.id)}
                    className="rounded-xl p-1.5 text-[var(--text-muted)] hover:bg-red-500/10 hover:text-red-500"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="mt-3">
                {audioUrls[note.id] ? (
                  <audio controls src={audioUrls[note.id]} className="h-10 w-full" />
                ) : (
                  <button
                    type="button"
                    onClick={() => void loadAudioPlayer(note)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--bg-subtle)] px-3.5 py-2 text-xs font-semibold hover:bg-[var(--accent-soft)]"
                  >
                    <Play className="h-3.5 w-3.5" />
                    {t("voice_load_audio")}
                  </button>
                )}
              </div>

              {note.error_message && (
                <p className="mt-2 text-xs text-rose-500">{t("voice_error").replace("{message}", note.error_message)}</p>
              )}

              <textarea
                rows={3}
                value={drafts[note.id] ?? note.effective_transcript}
                onChange={(e) => setDrafts((prev) => ({ ...prev, [note.id]: e.target.value }))}
                placeholder={t("voice_transcript_placeholder")}
                className="mt-3 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--accent-primary)]"
              />

              <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => void handleSaveTranscript(note)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] px-3.5 py-1.5 text-xs font-semibold"
                >
                  <Save className="h-3.5 w-3.5" />
                  {t("voice_save_transcript")}
                </button>
                <button
                  type="button"
                  onClick={() => void handlePromote(note.id, "journal")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/15 px-3.5 py-1.5 text-xs font-semibold text-amber-700 hover:bg-amber-500/25 dark:text-amber-300"
                >
                  <NotebookPen className="h-3.5 w-3.5" />
                  {t("voice_to_journal")}
                </button>
                <button
                  type="button"
                  onClick={() => void handlePromote(note.id, "task")}
                  className="btn-accent inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold"
                >
                  <CheckSquare className="h-3.5 w-3.5" />
                  {t("voice_to_task")}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
