import { apiFetchBlobUrl, escapeHtml, showToast } from "../../core/apiClient.js";
import { journalApi } from "./journalApi.js";

export function createJournalController({ onCreateTaskFromEntry, openModal, closeModal }) {
  const state = {
    books: [],
    entries: [],
    selectedBookId: "all",
    search: "",
  };

  async function render(container, sidebarExtra) {
    state.books = await journalApi.listBooks();
    state.entries = await journalApi.listEntries({
      bookId: state.selectedBookId,
      q: state.search,
    });

    sidebarExtra.innerHTML = `
      <div class="sidebar-section-title">Journals</div>
      ${state.books
        .map(
          (b) => `
          <button class="nav-item ${b.id === state.selectedBookId ? "active" : ""}" data-book-id="${escapeHtml(b.id)}">
            ${escapeHtml(b.name)}
          </button>`,
        )
        .join("")}
    `;
    sidebarExtra.querySelectorAll("[data-book-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.selectedBookId = btn.dataset.bookId;
        render(container, sidebarExtra);
      });
    });

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1>Journal</h1>
          <div class="muted">${state.entries.length} entries</div>
        </div>
        <div class="row">
          <input id="journal-search" class="input" style="width: 220px;" placeholder="Search notes, tags..." value="${escapeHtml(state.search)}" />
          <button id="new-entry-btn" class="btn btn-primary">+ New Entry</button>
        </div>
      </div>

      ${
        state.entries.length === 0
          ? `<div class="empty-card">No journal entries match. Create one to start capturing notes and ideas.</div>`
          : `<div class="entries-grid">
              ${state.entries
                .map(
                  (e) => `
                  <article class="card stack" data-entry-id="${escapeHtml(e.id)}" style="cursor:pointer;">
                    <div class="row-between">
                      <span class="pill">${escapeHtml(e.entry_date)}</span>
                      <span class="muted">${escapeHtml(e.time_label)}</span>
                    </div>
                    <strong>${escapeHtml(e.title || "(Untitled)")}</strong>
                    <div class="muted">${escapeHtml((e.body || "").slice(0, 160))}${(e.body || "").length > 160 ? "…" : ""}</div>
                    ${
                      e.tags && e.tags.length
                        ? `<div class="row">${e.tags.map((t) => `<span class="pill pill-muted">#${escapeHtml(t)}</span>`).join("")}</div>`
                        : ""
                    }
                  </article>`,
                )
                .join("")}
            </div>`
      }
    `;

    const searchInput = container.querySelector("#journal-search");
    searchInput.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        state.search = searchInput.value.trim();
        render(container, sidebarExtra);
      }
    });

    container.querySelector("#new-entry-btn").addEventListener("click", () => {
      openNewEntryModal(container, sidebarExtra);
    });

    container.querySelectorAll("[data-entry-id]").forEach((card) => {
      card.addEventListener("click", () => {
        const entry = state.entries.find((e) => e.id === card.dataset.entryId);
        if (entry) openEntryDetailModal(entry, container, sidebarExtra);
      });
    });
  }

  function openNewEntryModal(container, sidebarExtra) {
    const today = new Date().toISOString().slice(0, 10);
    const selectableBooks = state.books.filter((b) => b.id !== "all");
    openModal(`
      <h2>New Journal Entry</h2>
      <form id="entry-form" class="stack">
        <select name="journal_id" class="select">
          ${selectableBooks.map((b) => `<option value="${escapeHtml(b.id)}">${escapeHtml(b.name)}</option>`).join("")}
        </select>
        <input name="title" class="input" placeholder="Title or idea..." required />
        <textarea name="body" class="textarea" placeholder="Write your thoughts..."></textarea>
        <div class="row">
          <input name="entry_date" type="date" class="input" style="flex:1;" value="${today}" required />
          <input name="tags" class="input" style="flex:1;" placeholder="Tags (comma-separated)" />
        </div>
        <div class="row-between">
          <button type="button" class="btn btn-ghost" data-close-modal>Cancel</button>
          <button type="submit" class="btn btn-primary">Save Entry</button>
        </div>
      </form>
    `);
    document.getElementById("entry-form").addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      const tags = String(fd.get("tags") || "")
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      await journalApi.createEntry({
        journal_id: fd.get("journal_id") || "daily",
        title: fd.get("title"),
        body: fd.get("body"),
        entry_date: fd.get("entry_date"),
        time_label: new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }),
        tags,
      });
      closeModal();
      showToast("Journal entry saved");
      render(container, sidebarExtra);
    });
  }

  function openEditEntryModal(entry, container, sidebarExtra) {
    const selectableBooks = state.books.filter((b) => b.id !== "all");
    const tagsValue = (entry.tags || []).join(", ");
    openModal(`
      <h2>Edit Journal Entry</h2>
      <form id="edit-entry-form" class="stack">
        <select name="journal_id" class="select">
          ${selectableBooks
            .map(
              (b) =>
                `<option value="${escapeHtml(b.id)}" ${b.id === entry.journal_id ? "selected" : ""}>${escapeHtml(b.name)}</option>`,
            )
            .join("")}
        </select>
        <input name="title" class="input" placeholder="Title or idea..." value="${escapeHtml(entry.title)}" required />
        <textarea name="body" class="textarea" placeholder="Write your thoughts...">${escapeHtml(entry.body)}</textarea>
        <div class="row">
          <input name="entry_date" type="date" class="input" style="flex:1;" value="${escapeHtml(entry.entry_date)}" required />
          <input name="tags" class="input" style="flex:1;" placeholder="Tags (comma-separated)" value="${escapeHtml(tagsValue)}" />
        </div>
        <div class="row-between">
          <button type="button" id="cancel-edit-btn" class="btn btn-ghost">Cancel</button>
          <button type="submit" class="btn btn-primary">Save Changes</button>
        </div>
      </form>
    `);
    document.getElementById("cancel-edit-btn").addEventListener("click", () => {
      openEntryDetailModal(entry, container, sidebarExtra);
    });
    document.getElementById("edit-entry-form").addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      const tags = String(fd.get("tags") || "")
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      const updated = await journalApi.updateEntry(entry.id, {
        journal_id: fd.get("journal_id") || entry.journal_id,
        title: fd.get("title"),
        body: fd.get("body"),
        entry_date: fd.get("entry_date"),
        tags,
      });
      showToast("Journal entry updated");
      await render(container, sidebarExtra);
      openEntryDetailModal(updated, container, sidebarExtra);
    });
  }

  async function openEntryDetailModal(entry, container, sidebarExtra) {
    const attachments = await journalApi.listAttachments(entry.id);
    openModal(`
      <div class="stack">
        <div class="row-between">
          <span class="pill">${escapeHtml(entry.entry_date)} · ${escapeHtml(entry.time_label)}</span>
          <div class="row">
            <button id="edit-entry-btn" class="btn btn-sm">Edit</button>
            <button class="btn btn-ghost btn-sm" data-close-modal>Close</button>
          </div>
        </div>
        <h2 style="margin:0;">${escapeHtml(entry.title)}</h2>
        <div style="white-space:pre-wrap;">${escapeHtml(entry.body)}</div>
        ${
          entry.tags?.length
            ? `<div class="row">${entry.tags.map((t) => `<span class="pill pill-muted">#${escapeHtml(t)}</span>`).join("")}</div>`
            : ""
        }
        <div>
          <div class="row-between">
            <strong>Photos (${attachments.length})</strong>
            <label class="btn btn-sm" style="cursor:pointer;">
              + Upload Photo
              <input id="entry-photo-input" type="file" accept="image/*" class="hidden" />
            </label>
          </div>
          <div id="entry-photos" class="photo-strip"></div>
        </div>
        <div class="row-between" style="border-top:1px solid var(--border); padding-top:12px;">
          <button id="delete-entry-btn" class="btn btn-danger btn-sm">Delete Entry</button>
          <button id="to-task-btn" class="btn btn-primary">Create Task from Note</button>
        </div>
      </div>
    `);

    const strip = document.getElementById("entry-photos");
    for (const att of attachments) {
      const url = await apiFetchBlobUrl(att.file_url);
      if (url) {
        const img = document.createElement("img");
        img.src = url;
        img.alt = att.original_filename;
        img.className = "photo-thumb";
        strip.appendChild(img);
      }
    }

    document.getElementById("entry-photo-input").addEventListener("change", async (ev) => {
      const file = ev.target.files?.[0];
      if (!file) return;
      await journalApi.uploadPhoto(entry.id, file);
      showToast("Photo uploaded");
      openEntryDetailModal(entry, container, sidebarExtra);
    });

    document.getElementById("edit-entry-btn").addEventListener("click", () => {
      openEditEntryModal(entry, container, sidebarExtra);
    });

    document.getElementById("to-task-btn").addEventListener("click", () => {
      closeModal();
      onCreateTaskFromEntry(entry);
    });

    document.getElementById("delete-entry-btn").addEventListener("click", async () => {
      if (!window.confirm(`Delete journal entry "${entry.title || "Untitled"}"? This cannot be undone.`)) {
        return;
      }
      await journalApi.deleteEntry(entry.id);
      closeModal();
      showToast("Entry deleted");
      render(container, sidebarExtra);
    });
  }

  return { render, openEntryById: async (entryId, container, sidebarExtra) => {
    await render(container, sidebarExtra);
    const entry = state.entries.find((e) => e.id === entryId);
    if (entry) openEntryDetailModal(entry, container, sidebarExtra);
  }};
}
