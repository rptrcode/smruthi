import { escapeHtml, showToast } from "../../core/apiClient.js";
import { voiceApi } from "./voiceApi.js";

export function createVoiceController() {
  let mediaRecorder = null;
  let chunks = [];
  let startedAt = 0;

  async function render(container, sidebarExtra) {
    sidebarExtra.innerHTML = "";
    const notes = await voiceApi.listVoiceNotes();
    const isRecording = mediaRecorder && mediaRecorder.state === "recording";

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1>Voice Notes</h1>
          <div class="muted">Record in browser, review/edit transcript, and save to Journal or Tasks</div>
        </div>
        <div class="row">
          <button id="record-btn" class="btn ${isRecording ? "btn-danger" : "btn-primary"}">
            ${isRecording ? "Stop & Upload" : "Start Recording"}
          </button>
          <label class="btn" style="cursor:pointer;">
            Upload Audio
            <input id="voice-file-input" type="file" accept="audio/*" class="hidden" />
          </label>
        </div>
      </div>

      <div class="stack">
        ${
          notes.length === 0
            ? `<div class="empty-card">No voice notes yet. Record with your microphone or upload an audio clip.</div>`
            : notes
                .map(
                  (n) => `
                  <article class="card stack">
                    <div class="row-between">
                      <strong>${escapeHtml(n.original_filename)}</strong>
                      <span class="pill">${escapeHtml(n.status.toUpperCase())}</span>
                    </div>
                    ${n.error_message ? `<div class="error-text">${escapeHtml(n.error_message)}</div>` : ""}
                    <textarea class="textarea" data-transcript-id="${escapeHtml(n.id)}">${escapeHtml(n.effective_transcript)}</textarea>
                    <div class="row-between">
                      <div class="row">
                        <button class="btn btn-sm" data-save-tx="${escapeHtml(n.id)}">Save Text</button>
                        ${n.status === "failed" ? `<button class="btn btn-sm" data-retry-tx="${escapeHtml(n.id)}">Retry</button>` : ""}
                        <button class="btn btn-sm" data-to-journal="${escapeHtml(n.id)}">→ Journal</button>
                        <button class="btn btn-sm" data-to-task="${escapeHtml(n.id)}">→ Task</button>
                      </div>
                      <button class="btn btn-danger btn-sm" data-del-voice="${escapeHtml(n.id)}">Delete</button>
                    </div>
                  </article>`,
                )
                .join("")
        }
      </div>
    `;

    container.querySelector("#record-btn").addEventListener("click", async () => {
      if (mediaRecorder && mediaRecorder.state === "recording") {
        mediaRecorder.stop();
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        showToast("Browser microphone requires HTTPS or localhost");
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      chunks = [];
      startedAt = Date.now();
      mediaRecorder = new MediaRecorder(stream);
      mediaRecorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      mediaRecorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const duration = Math.max(0.5, (Date.now() - startedAt) / 1000);
        const blob = new Blob(chunks, { type: "audio/webm" });
        const file = new File([blob], `voice_${Date.now()}.webm`, { type: "audio/webm" });
        await voiceApi.uploadVoiceNote(file, Number(duration.toFixed(1)));
        showToast("Voice note uploaded");
        render(container, sidebarExtra);
      };
      mediaRecorder.start();
      render(container, sidebarExtra);
    });

    container.querySelector("#voice-file-input").addEventListener("change", async (ev) => {
      const file = ev.target.files?.[0];
      if (!file) return;
      await voiceApi.uploadVoiceNote(file);
      showToast("Audio uploaded");
      render(container, sidebarExtra);
    });

    container.querySelectorAll("[data-save-tx]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.saveTx;
        const text = container.querySelector(`[data-transcript-id="${id}"]`).value;
        await voiceApi.updateTranscript(id, text);
        showToast("Transcript saved");
      });
    });

    container.querySelectorAll("[data-retry-tx]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await voiceApi.retry(btn.dataset.retryTx);
        render(container, sidebarExtra);
      });
    });

    container.querySelectorAll("[data-to-journal]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await voiceApi.toJournal(btn.dataset.toJournal);
        showToast("Saved as Journal entry");
        render(container, sidebarExtra);
      });
    });

    container.querySelectorAll("[data-to-task]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await voiceApi.toTask(btn.dataset.toTask);
        showToast("Saved as Task");
        render(container, sidebarExtra);
      });
    });

    container.querySelectorAll("[data-del-voice]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await voiceApi.deleteVoiceNote(btn.dataset.delVoice);
        showToast("Voice note deleted");
        render(container, sidebarExtra);
      });
    });
  }

  return { render };
}
