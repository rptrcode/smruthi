import { apiFetchBlobUrl, escapeHtml, showToast } from "../../core/apiClient.js";
import { journalApi } from "./journalApi.js";
import { renderCalendarDay, renderEntryList, renderEntryLocation, renderJournalTrash, renderNewEntryForm, renderEditEntryForm } from "./journalView.js";
import { createJournalCalendarController, journalDateKey } from "./journalCalendarController.js";
import { createJournalMapController } from "./journalMapController.js";
import { createCitySelection } from "./journalCityController.js";

export function createJournalController({ onCreateTaskFromEntry, openModal, closeModal }) {
  const state = {
    books: [],
    entries: [],
    selectedBookId: "all",
    search: "",
    view: "list",
  };

  const calendar = createJournalCalendarController();
  const map = createJournalMapController();

  async function render(container, sidebarExtra) {
    state.books = await journalApi.listBooks();
    const showingTrash = state.view === "trash";
    state.entries = await journalApi.listEntries(showingTrash
      ? { status: "trash" }
      : { bookId: state.selectedBookId, q: state.search });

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
        <div class="row${showingTrash ? " hidden" : ""}">
          <input id="journal-search" class="input" style="width: 220px;" placeholder="Search notes, tags..." value="${escapeHtml(state.search)}" />
          <button id="new-entry-btn" class="btn btn-primary">+ New Entry</button>
        </div>
      </div>

      <div class="row journal-view-switch" role="group" aria-label="Journal view">
        <button type="button" class="btn btn-sm" data-journal-view="list" aria-pressed="${state.view === "list"}">List</button>
        <button type="button" class="btn btn-sm" data-journal-view="calendar" aria-pressed="${state.view === "calendar"}">Calendar</button>
        <button type="button" class="btn btn-sm" data-journal-view="map" aria-pressed="${state.view === "map"}">Map</button>
        <button type="button" class="btn btn-sm" data-journal-view="trash" aria-pressed="${showingTrash}">Trash</button>
      </div>
      ${state.view === "calendar"
        ? '<div id="journal-calendar-panel"></div>'
        : state.view === "map" ? '<div id="journal-map-panel"></div>'
        : showingTrash ? renderJournalTrash(state.entries) : renderEntryList(state.entries)}
    `;

    container.querySelectorAll("[data-journal-view]").forEach((button) => {
      button.addEventListener("click", () => {
        if (button.dataset.journalView === state.view) return;
        state.view = button.dataset.journalView;
        render(container, sidebarExtra);
      });
    });

    container.querySelectorAll("[data-restore-entry]").forEach((button) => {
      button.addEventListener("click", async () => {
        button.disabled = true;
        try {
          await journalApi.restoreEntry(button.dataset.restoreEntry);
          await render(container, sidebarExtra);
          showToast("Journal entry restored");
        } catch (error) {
          button.disabled = false;
          showToast(error.message || "Could not restore the entry");
        }
      });
    });

    const calendarPanel = container.querySelector("#journal-calendar-panel");
    if (calendarPanel) {
      calendar.render(calendarPanel, state.entries, (dateLabel, entries) => {
        if (entries.length === 1) {
          openEntryDetailModal(entries[0], container, sidebarExtra);
          return;
        }
        openModal(renderCalendarDay(dateLabel, entries));
        document.querySelectorAll("[data-calendar-entry-index]").forEach((button) => {
          button.addEventListener("click", () => {
            const entry = entries[Number(button.dataset.calendarEntryIndex)];
            openEntryDetailModal(entry, container, sidebarExtra);
          });
        });
      });
    }

    const mapPanel = container.querySelector("#journal-map-panel");
    if (mapPanel) map.render(mapPanel, state.entries, (entry) => openEntryDetailModal(entry, container, sidebarExtra));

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
    const now = new Date();
    const today = journalDateKey(now);
    const time = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const selectableBooks = state.books.filter((b) => b.id !== "all");
    openModal(renderNewEntryForm({ books: selectableBooks, date: today, time }));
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
        time_label: String(fd.get("entry_time")),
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
    openModal(renderEditEntryForm({ entry, books: selectableBooks, tags: tagsValue }));
    const citySelection = createCitySelection(document.getElementById("edit-entry-city"), entry.location || null);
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
        location: citySelection.getLocation(),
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
        ${renderEntryLocation(entry.location)}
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
          <button id="delete-entry-btn" class="btn btn-danger btn-sm">Move to Trash</button>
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
      await render(container, sidebarExtra);
      const updated = await journalApi.getEntry(entry.id);
      openEntryDetailModal(updated, container, sidebarExtra);
    });

    document.getElementById("edit-entry-btn").addEventListener("click", () => {
      openEditEntryModal(entry, container, sidebarExtra);
    });

    document.getElementById("to-task-btn").addEventListener("click", () => {
      closeModal();
      onCreateTaskFromEntry(entry);
    });

    const trashButton = document.getElementById("delete-entry-btn");
    trashButton.addEventListener("click", async () => {
      if (!window.confirm(`Move "${entry.title || "Untitled"}" to Trash? You can restore it later.`)) return;
      trashButton.disabled = true;
      try {
        await journalApi.trashEntry(entry.id);
        closeModal();
        await render(container, sidebarExtra);
        showToast("Journal entry moved to Trash");
      } catch (error) {
        trashButton.disabled = false;
        showToast(error.message || "Could not move the entry to Trash");
      }
    });
  }

  return { render, openEntryById: async (entryId, container, sidebarExtra) => {
    if (state.view === "trash") state.view = "list";
    try {
      await render(container, sidebarExtra);
      const entry = await journalApi.getEntry(entryId);
      openEntryDetailModal(entry, container, sidebarExtra);
    } catch (error) {
      showToast(error.status === 404 ? "This journal entry is unavailable" : error.message);
    }
  }};
}
