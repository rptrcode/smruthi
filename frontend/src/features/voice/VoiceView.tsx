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
import { apiDelete, apiFetchBlobUrl, apiGet, apiPost, apiPut, apiUpload } from "../../lib/apiClient";
import type { VoiceNote } from "../../types/api";

interface VoiceViewProps {
  showToast: (msg: string) => void;
}

export function VoiceView({ showToast }: VoiceViewProps) {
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
      setDrafts((prev) => {
        const next = { ...prev };
        for (const n of list) {
          if (next[n.id] === undefined) next[n.id] = n.effective_transcript || "";
        }
        return next;
      });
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

  async function uploadAudioFile(file: File | Blob, filename: string, durationSec?: number) {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file, filename);
      if (durationSec !== undefined) fd.append("duration_seconds", String(durationSec));
      await apiUpload("/api/voice-notes", fd);
      showToast("Voice note uploaded for local transcription");
      await loadNotes();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function startRecording() {
    if (!navigator.mediaDevices?.getUserMedia) {
      showToast("Microphone recording requires HTTPS or localhost.");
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
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        void uploadAudioFile(blob, `voice-${Date.now()}.webm`, secondsRef.current);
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
    else showToast("Could not load audio stream");
  }

  async function handleSaveTranscript(noteId: string) {
    try {
      await apiPut(`/api/voice-notes/${encodeURIComponent(noteId)}`, {
        edited_transcript: drafts[noteId] || "",
      });
      showToast("Transcript saved");
      await loadNotes();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Save failed");
    }
  }

  async function handleRetry(noteId: string) {
    try {
      await apiPost(`/api/voice-notes/${encodeURIComponent(noteId)}/retry`, {});
      showToast("Retry queued");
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
        showToast("Promoted to Journal entry");
      } else {
        await apiPost(`/api/voice-notes/${encodeURIComponent(noteId)}/to-task`, { priority: 4 });
        showToast("Promoted to Task");
      }
      await loadNotes();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Promotion failed");
    }
  }

  async function handleDelete(noteId: string) {
    if (!window.confirm("Delete this voice note and audio file?")) return;
    try {
      await apiDelete(`/api/voice-notes/${encodeURIComponent(noteId)}`);
      setNotes((prev) => prev.filter((n) => n.id !== noteId));
      showToast("Voice note deleted");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Delete failed");
    }
  }

  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");

  return (
    <div className="space-y-5">
      {/* Studio Recorder Card */}
      <div className="surface-card rounded-3xl p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/15 px-3 py-1 text-xs font-semibold text-rose-600 dark:text-rose-400">
              <Mic className="h-3.5 w-3.5" />
              <span>Local Transcription Studio</span>
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight">Voice Notes</h1>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              Record over HTTPS, edit local transcripts, and promote into Journal entries or Tasks.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {recording ? (
              <button
                type="button"
                onClick={stopRecording}
                className="inline-flex items-center gap-2 rounded-2xl bg-rose-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-rose-500/30 animate-pulse"
              >
                <Square className="h-4 w-4 fill-current" />
                <span>Stop ({mm}:{ss})</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={uploading}
                onClick={() => void startRecording()}
                className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-rose-600 to-amber-500 px-5 py-3 text-sm font-semibold text-white shadow-md hover:brightness-110 disabled:opacity-50"
              >
                <Mic className="h-4 w-4" />
                <span>{uploading ? "Uploading…" : "Record Voice Note"}</span>
              </button>
            )}

            <label className="inline-flex cursor-pointer items-center gap-2 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 py-3 text-sm font-semibold hover:border-indigo-400">
              <Upload className="h-4 w-4" />
              <span>Upload Audio</span>
              <input
                type="file"
                accept="audio/*"
                disabled={uploading}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void uploadAudioFile(f, f.name);
                }}
                className="hidden"
              />
            </label>
          </div>
        </div>
      </div>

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
          <h2 className="mt-3 text-lg font-semibold">No voice notes yet</h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">Tap Record Voice Note above to capture a thought hands-free.</p>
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
                      Retry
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
                    Load Audio Player
                  </button>
                )}
              </div>

              {note.error_message && (
                <p className="mt-2 text-xs text-rose-500">Error: {note.error_message}</p>
              )}

              <textarea
                rows={3}
                value={drafts[note.id] ?? note.effective_transcript}
                onChange={(e) => setDrafts((prev) => ({ ...prev, [note.id]: e.target.value }))}
                placeholder="Transcript appears here once ready…"
                className="mt-3 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
              />

              <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => void handleSaveTranscript(note.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] px-3.5 py-1.5 text-xs font-semibold"
                >
                  <Save className="h-3.5 w-3.5" />
                  Save Transcript
                </button>
                <button
                  type="button"
                  onClick={() => void handlePromote(note.id, "journal")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/15 px-3.5 py-1.5 text-xs font-semibold text-amber-700 hover:bg-amber-500/25 dark:text-amber-300"
                >
                  <NotebookPen className="h-3.5 w-3.5" />
                  To Journal
                </button>
                <button
                  type="button"
                  onClick={() => void handlePromote(note.id, "task")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
                >
                  <CheckSquare className="h-3.5 w-3.5" />
                  To Task
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
