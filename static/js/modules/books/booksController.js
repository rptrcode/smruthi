import { apiFetchBlobUrl, escapeHtml, showToast } from "../../core/apiClient.js";
import { booksApi } from "./booksApi.js";

const STATUS_META = {
  reading: { label: "Reading", pillClass: "pill-positive" },
  to_read: { label: "To Read", pillClass: "pill-muted" },
  finished: { label: "Finished", pillClass: "pill-positive" },
  wishlist: { label: "Wishlist", pillClass: "pill-muted" },
  paused: { label: "Paused", pillClass: "pill-muted" },
  dnf: { label: "DNF", pillClass: "pill-muted" },
};

const FORMAT_LABELS = {
  physical: "Physical",
  ebook: "Ebook",
  audiobook: "Audiobook",
};

const STATUS_KEYS = ["reading", "to_read", "finished", "wishlist", "paused", "dnf"];

export function createBooksController({ onCreateReadingTask, openModal, closeModal }) {
  const state = {
    summary: {
      total: 0,
      reading_now: 0,
      finished_this_year: 0,
      pages_read: 0,
      lent_out: 0,
      by_status: {},
    },
    books: [],
    selectedShelf: "all", // "all" | "lent" | one of STATUS_KEYS
    selectedFormat: "",
    search: "",
  };

  async function render(container, sidebarExtra) {
    const lentOnly = state.selectedShelf === "lent";
    const statusParam =
      state.selectedShelf === "all" || lentOnly ? "" : state.selectedShelf;

    const [summary, books] = await Promise.all([
      booksApi.getSummary(),
      booksApi.listBooks({
        status: statusParam,
        format: state.selectedFormat,
        q: state.search,
        lentOnly,
      }),
    ]);
    state.summary = summary;
    state.books = books;

    renderSidebar(sidebarExtra, container);
    renderMain(container, sidebarExtra);
  }

  function renderSidebar(sidebarExtra, container) {
    const byStatus = state.summary.by_status || {};
    sidebarExtra.innerHTML = `
      <div class="sidebar-section-title">Reading Shelves</div>
      <div class="stack" style="gap:4px;">
        <button class="nav-item ${state.selectedShelf === "all" ? "active" : ""}" data-book-shelf="all">
          <span>All Books</span>
          <span class="pill pill-muted">${state.summary.total}</span>
        </button>
        ${STATUS_KEYS.map((key) => {
          const meta = STATUS_META[key];
          const count = byStatus[key] || 0;
          return `
            <button class="nav-item ${state.selectedShelf === key ? "active" : ""}" data-book-shelf="${key}">
              <span>${escapeHtml(meta.label)}</span>
              <span class="pill pill-muted">${count}</span>
            </button>
          `;
        }).join("")}
        <button class="nav-item ${state.selectedShelf === "lent" ? "active" : ""}" data-book-shelf="lent">
          <span>Lent Out</span>
          <span class="pill ${state.summary.lent_out > 0 ? "pill-positive" : "pill-muted"}">${state.summary.lent_out}</span>
        </button>
      </div>
    `;

    sidebarExtra.querySelectorAll("[data-book-shelf]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.selectedShelf = btn.dataset.bookShelf;
        render(container, sidebarExtra);
      });
    });
  }

  function renderMain(container, sidebarExtra) {
    const s = state.summary;
    const shelfTitle =
      state.selectedShelf === "all"
        ? "Books & Reading"
        : state.selectedShelf === "lent"
          ? "Lent Out Books"
          : `${STATUS_META[state.selectedShelf]?.label || "Books"}`;

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1>${escapeHtml(shelfTitle)}</h1>
          <p class="muted">Track your library, reading progress, quotes &amp; highlights, and lent books.</p>
        </div>
        <button id="new-book-btn" class="btn btn-primary">+ Add Book</button>
      </div>

      <div class="card-grid" style="grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); margin-bottom:16px;">
        <div class="card">
          <div class="muted" style="font-size:12px;">Reading Now</div>
          <div style="font-size:24px; font-weight:700;">${s.reading_now}</div>
        </div>
        <div class="card">
          <div class="muted" style="font-size:12px;">Finished This Year</div>
          <div style="font-size:24px; font-weight:700;">${s.finished_this_year}</div>
        </div>
        <div class="card">
          <div class="muted" style="font-size:12px;">Pages Read</div>
          <div style="font-size:24px; font-weight:700;">${s.pages_read.toLocaleString()}</div>
        </div>
        <div class="card">
          <div class="muted" style="font-size:12px;">Lent Out</div>
          <div style="font-size:24px; font-weight:700;">${s.lent_out}</div>
        </div>
      </div>

      <div class="row-between" style="margin-bottom:14px; gap:10px; flex-wrap:wrap;">
        <form id="books-search-form" class="row" style="flex:1; min-width:220px;">
          <input
            id="books-search-input"
            class="input"
            style="flex:1;"
            placeholder="Search title, author, shelf, tags, or review..."
            value="${escapeHtml(state.search)}"
          />
          <button type="submit" class="btn">Search</button>
          ${state.search ? `<button type="button" id="books-clear-search" class="btn btn-ghost">Clear</button>` : ""}
        </form>

        <div class="row" style="gap:6px;">
          <button class="btn btn-sm ${!state.selectedFormat ? "btn-primary" : ""}" data-book-format="">All Formats</button>
          ${Object.entries(FORMAT_LABELS)
            .map(
              ([k, label]) =>
                `<button class="btn btn-sm ${state.selectedFormat === k ? "btn-primary" : ""}" data-book-format="${k}">${label}</button>`
            )
            .join("")}
        </div>
      </div>

      ${
        state.books.length === 0
          ? `<div class="empty-card">No books on this shelf yet. Click <strong>+ Add Book</strong> to start tracking.</div>`
          : `<div class="card-grid">
              ${state.books.map((book) => renderBookCard(book)).join("")}
            </div>`
      }
    `;

    document.getElementById("new-book-btn")?.addEventListener("click", () => {
      openBookFormModal(null, container, sidebarExtra);
    });

    document.getElementById("books-search-form")?.addEventListener("submit", (ev) => {
      ev.preventDefault();
      state.search = document.getElementById("books-search-input")?.value.trim() || "";
      render(container, sidebarExtra);
    });

    document.getElementById("books-clear-search")?.addEventListener("click", () => {
      state.search = "";
      render(container, sidebarExtra);
    });

    container.querySelectorAll("[data-book-format]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.selectedFormat = btn.dataset.bookFormat;
        render(container, sidebarExtra);
      });
    });

    container.querySelectorAll("[data-open-book]").forEach((el) => {
      el.addEventListener("click", () => {
        const book = state.books.find((b) => b.id === el.dataset.openBook);
        if (book) openBookDetailModal(book, container, sidebarExtra);
      });
    });

    container.querySelectorAll("[data-quick-page]").forEach((btn) => {
      btn.addEventListener("click", async (ev) => {
        ev.stopPropagation();
        const bookId = btn.dataset.quickPage;
        const delta = Number(btn.dataset.delta || 0);
        const book = state.books.find((b) => b.id === bookId);
        if (!book) return;
        const nextPage = Math.max(0, (book.current_page || 0) + delta);
        await booksApi.updateBook(book.id, { current_page: nextPage });
        showToast(`Updated progress to page ${nextPage}`);
        render(container, sidebarExtra);
      });
    });
  }

  function renderBookCard(book) {
    const meta = STATUS_META[book.status] || { label: book.status, pillClass: "pill-muted" };
    const stars = book.rating ? "★".repeat(book.rating) + "☆".repeat(5 - book.rating) : "";
    const pageLabel = book.total_pages
      ? `${book.current_page} / ${book.total_pages} pp (${book.progress_percent}%)`
      : book.current_page > 0
        ? `Page ${book.current_page}`
        : "";

    return `
      <article class="card" style="cursor:pointer;" data-open-book="${escapeHtml(book.id)}">
        <div class="row-between" style="margin-bottom:6px;">
          <span class="pill ${meta.pillClass}">${escapeHtml(meta.label)}</span>
          <span class="muted" style="font-size:12px;">${escapeHtml(FORMAT_LABELS[book.format] || book.format)} · ${escapeHtml(book.language)}</span>
        </div>
        <h3 style="margin:4px 0 2px;">${escapeHtml(book.title)}</h3>
        ${book.author ? `<div class="muted" style="font-size:13px; margin-bottom:8px;">by ${escapeHtml(book.author)}</div>` : ""}

        ${
          book.total_pages || book.status === "reading"
            ? `
          <div style="margin:8px 0;">
            <div style="height:6px; background:var(--border); border-radius:999px; overflow:hidden;">
              <div style="height:100%; width:${book.progress_percent}%; background:var(--accent);"></div>
            </div>
            <div class="row-between" style="margin-top:4px; font-size:12px;">
              <span class="muted">${escapeHtml(pageLabel)}</span>
              ${
                book.status === "reading"
                  ? `<button class="btn btn-ghost btn-sm" style="padding:2px 6px; font-size:11px;" data-quick-page="${escapeHtml(book.id)}" data-delta="10">+10p</button>`
                  : ""
              }
            </div>
          </div>
        `
            : ""
        }

        <div class="row-between" style="margin-top:8px; font-size:12px;">
          <span style="color:var(--accent);">${stars}</span>
          <span class="muted">${book.notes.length} note${book.notes.length === 1 ? "" : "s"}</span>
        </div>

        ${
          book.lent_to
            ? `<div class="pill pill-muted" style="margin-top:8px; font-size:11px;">Lent to ${escapeHtml(book.lent_to)}${book.lent_on ? ` (${escapeHtml(book.lent_on)})` : ""}</div>`
            : ""
        }
        ${
          book.tags.length
            ? `<div class="row" style="margin-top:8px; flex-wrap:wrap; gap:4px;">
                ${book.tags.map((t) => `<span class="pill pill-muted" style="font-size:11px;">#${escapeHtml(t)}</span>`).join("")}
              </div>`
            : ""
        }
      </article>
    `;
  }

  function openBookFormModal(existing, container, sidebarExtra) {
    const isEdit = Boolean(existing);
    const defaultStatus =
      existing?.status ||
      (STATUS_KEYS.includes(state.selectedShelf) ? state.selectedShelf : "to_read");

    openModal(`
      <div class="row-between" style="margin-bottom:12px;">
        <h2>${isEdit ? "Edit Book" : "Add Book"}</h2>
        <button class="btn btn-ghost btn-sm" data-close-modal>✕</button>
      </div>
      <form id="book-form" class="stack">
        <div class="row" style="gap:10px;">
          <div style="flex:2;">
            <label class="muted" style="font-size:12px;">Title *</label>
            <input name="title" class="input" required value="${escapeHtml(existing?.title || "")}" placeholder="e.g. Malegalalli Madumagalu" />
          </div>
          <div style="flex:1;">
            <label class="muted" style="font-size:12px;">Author</label>
            <input name="author" class="input" value="${escapeHtml(existing?.author || "")}" placeholder="e.g. Kuvempu" />
          </div>
        </div>

        <div class="row" style="gap:10px;">
          <div style="flex:1;">
            <label class="muted" style="font-size:12px;">Shelf / Status</label>
            <select name="status" class="input">
              ${STATUS_KEYS.map(
                (k) => `<option value="${k}" ${defaultStatus === k ? "selected" : ""}>${STATUS_META[k].label}</option>`
              ).join("")}
            </select>
          </div>
          <div style="flex:1;">
            <label class="muted" style="font-size:12px;">Format</label>
            <select name="format" class="input">
              ${Object.entries(FORMAT_LABELS)
                .map(
                  ([k, label]) =>
                    `<option value="${k}" ${(existing?.format || "physical") === k ? "selected" : ""}>${label}</option>`
                )
                .join("")}
            </select>
          </div>
          <div style="flex:1;">
            <label class="muted" style="font-size:12px;">Language</label>
            <input name="language" class="input" value="${escapeHtml(existing?.language || "English")}" />
          </div>
        </div>

        <div class="row" style="gap:10px;">
          <div style="flex:1;">
            <label class="muted" style="font-size:12px;">Current Page</label>
            <input name="current_page" type="number" min="0" class="input" value="${existing?.current_page ?? 0}" />
          </div>
          <div style="flex:1;">
            <label class="muted" style="font-size:12px;">Total Pages</label>
            <input name="total_pages" type="number" min="1" class="input" value="${existing?.total_pages ?? ""}" placeholder="Optional" />
          </div>
          <div style="flex:1;">
            <label class="muted" style="font-size:12px;">Rating (1–5)</label>
            <select name="rating" class="input">
              <option value="">Unrated</option>
              ${[5, 4, 3, 2, 1]
                .map((r) => `<option value="${r}" ${existing?.rating === r ? "selected" : ""}>${"★".repeat(r)} (${r})</option>`)
                .join("")}
            </select>
          </div>
        </div>

        <div class="row" style="gap:10px;">
          <div style="flex:1;">
            <label class="muted" style="font-size:12px;">Started On</label>
            <input name="started_on" type="date" class="input" value="${escapeHtml(existing?.started_on || "")}" />
          </div>
          <div style="flex:1;">
            <label class="muted" style="font-size:12px;">Finished On</label>
            <input name="finished_on" type="date" class="input" value="${escapeHtml(existing?.finished_on || "")}" />
          </div>
        </div>

        <div class="row" style="gap:10px;">
          <div style="flex:1;">
            <label class="muted" style="font-size:12px;">Shelf / Location</label>
            <input name="shelf_location" class="input" value="${escapeHtml(existing?.shelf_location || "")}" placeholder="e.g. Study bookshelf / Kindle" />
          </div>
          <div style="flex:1;">
            <label class="muted" style="font-size:12px;">ISBN</label>
            <input name="isbn" class="input" value="${escapeHtml(existing?.isbn || "")}" placeholder="Optional" />
          </div>
        </div>

        <div class="row" style="gap:10px;">
          <div style="flex:1;">
            <label class="muted" style="font-size:12px;">Lent To</label>
            <input name="lent_to" class="input" value="${escapeHtml(existing?.lent_to || "")}" placeholder="Leave blank if with you" />
          </div>
          <div style="flex:1;">
            <label class="muted" style="font-size:12px;">Lent On</label>
            <input name="lent_on" type="date" class="input" value="${escapeHtml(existing?.lent_on || "")}" />
          </div>
        </div>

        <div>
          <label class="muted" style="font-size:12px;">Tags (comma-separated)</label>
          <input name="tags" class="input" value="${escapeHtml((existing?.tags || []).join(", "))}" placeholder="e.g. kannada, fiction, productivity" />
        </div>

        <div>
          <label class="muted" style="font-size:12px;">Review / Summary</label>
          <textarea name="review" rows="3" class="input" placeholder="Key takeaways or review...">${escapeHtml(existing?.review || "")}</textarea>
        </div>

        <div class="row-between" style="margin-top:8px;">
          <button type="button" class="btn btn-ghost" data-close-modal>Cancel</button>
          <button type="submit" class="btn btn-primary">${isEdit ? "Save Changes" : "Add Book"}</button>
        </div>
      </form>
    `);

    document.getElementById("book-form")?.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      const totalRaw = String(fd.get("total_pages") || "").trim();
      const ratingRaw = String(fd.get("rating") || "").trim();
      const payload = {
        title: String(fd.get("title") || "").trim(),
        author: String(fd.get("author") || "").trim(),
        status: String(fd.get("status") || "to_read"),
        format: String(fd.get("format") || "physical"),
        language: String(fd.get("language") || "English").trim() || "English",
        current_page: Number(fd.get("current_page") || 0),
        total_pages: totalRaw ? Number(totalRaw) : null,
        rating: ratingRaw ? Number(ratingRaw) : null,
        started_on: String(fd.get("started_on") || "").trim() || null,
        finished_on: String(fd.get("finished_on") || "").trim() || null,
        shelf_location: String(fd.get("shelf_location") || "").trim(),
        isbn: String(fd.get("isbn") || "").trim(),
        lent_to: String(fd.get("lent_to") || "").trim(),
        lent_on: String(fd.get("lent_on") || "").trim() || null,
        tags: String(fd.get("tags") || "")
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        review: String(fd.get("review") || "").trim(),
      };

      try {
        if (isEdit) {
          await booksApi.updateBook(existing.id, payload);
          showToast("Book updated");
        } else {
          await booksApi.createBook(payload);
          showToast("Book added");
        }
        closeModal();
        await render(container, sidebarExtra);
      } catch (err) {
        showToast(err.message || "Failed to save book");
      }
    });
  }

  async function openBookDetailModal(bookSummary, container, sidebarExtra) {
    const [book, attachments] = await Promise.all([
      booksApi.getBook(bookSummary.id),
      booksApi.listAttachments(bookSummary.id).catch(() => []),
    ]);
    const meta = STATUS_META[book.status] || { label: book.status, pillClass: "pill-muted" };

    openModal(`
      <div class="stack" style="gap:14px;">
        <div class="row-between">
          <div>
            <span class="pill ${meta.pillClass}">${escapeHtml(meta.label)}</span>
            <span class="muted" style="font-size:12px; margin-left:6px;">${escapeHtml(FORMAT_LABELS[book.format] || book.format)} · ${escapeHtml(book.language)}</span>
            <h2 style="margin-top:6px;">${escapeHtml(book.title)}</h2>
            ${book.author ? `<div class="muted">by ${escapeHtml(book.author)}</div>` : ""}
          </div>
          <button class="btn btn-ghost btn-sm" data-close-modal>✕</button>
        </div>

        <div class="card" style="padding:12px;">
          <div class="row-between" style="margin-bottom:6px;">
            <strong>Reading Progress</strong>
            <span class="muted">${book.progress_percent}%${book.total_pages ? ` (${book.current_page} / ${book.total_pages} pp)` : ` (Page ${book.current_page})`}</span>
          </div>
          <div style="height:8px; background:var(--border); border-radius:999px; overflow:hidden; margin-bottom:10px;">
            <div style="height:100%; width:${book.progress_percent}%; background:var(--accent);"></div>
          </div>
          <form id="book-progress-form" class="row" style="gap:8px;">
            <input name="current_page" type="number" min="0" class="input" style="width:120px;" value="${book.current_page}" />
            <button type="submit" class="btn btn-sm btn-primary">Update Page</button>
            ${
              book.status !== "finished"
                ? `<button type="button" id="mark-finished-btn" class="btn btn-sm">Mark Finished</button>`
                : ""
            }
          </form>
        </div>

        <div class="row" style="gap:12px; flex-wrap:wrap; font-size:13px;">
          ${book.rating ? `<span><strong>Rating:</strong> ${"★".repeat(book.rating)}</span>` : ""}
          ${book.started_on ? `<span><strong>Started:</strong> ${escapeHtml(book.started_on)}</span>` : ""}
          ${book.finished_on ? `<span><strong>Finished:</strong> ${escapeHtml(book.finished_on)}</span>` : ""}
          ${book.shelf_location ? `<span><strong>Shelf:</strong> ${escapeHtml(book.shelf_location)}</span>` : ""}
          ${book.isbn ? `<span><strong>ISBN:</strong> ${escapeHtml(book.isbn)}</span>` : ""}
          ${book.lent_to ? `<span><strong>Lent to:</strong> ${escapeHtml(book.lent_to)}${book.lent_on ? ` (${escapeHtml(book.lent_on)})` : ""}</span>` : ""}
        </div>

        ${book.review ? `<div><strong>Review &amp; Summary</strong><p style="margin-top:4px; white-space:pre-wrap;">${escapeHtml(book.review)}</p></div>` : ""}

        <div>
          <div class="row-between" style="margin-bottom:6px;">
            <strong>Quotes &amp; Highlights (${book.notes.length})</strong>
          </div>
          <div class="stack" style="gap:8px; margin-bottom:10px;">
            ${
              book.notes.length === 0
                ? `<div class="muted" style="font-size:13px;">No quotes or highlights yet.</div>`
                : book.notes
                    .map(
                      (n) => `
                <div class="card" style="padding:10px;">
                  <div class="row-between" style="font-size:12px; margin-bottom:4px;">
                    <span class="pill pill-muted">${escapeHtml(n.note_type)}${n.page_number !== null ? ` · p.${n.page_number}` : ""}${n.chapter ? ` · ${escapeHtml(n.chapter)}` : ""}</span>
                    <button class="btn btn-ghost btn-sm" data-delete-note="${escapeHtml(n.id)}" style="padding:2px 6px;">Delete</button>
                  </div>
                  <div style="white-space:pre-wrap; font-size:13px;">${escapeHtml(n.content)}</div>
                </div>
              `
                    )
                    .join("")
            }
          </div>
          <form id="add-book-note-form" class="stack" style="gap:6px;">
            <div class="row" style="gap:6px;">
              <select name="note_type" class="input" style="width:120px;">
                <option value="quote">Quote</option>
                <option value="note">Note</option>
                <option value="summary">Summary</option>
              </select>
              <input name="page_number" type="number" min="0" class="input" style="width:100px;" placeholder="Page #" />
              <input name="chapter" class="input" style="flex:1;" placeholder="Chapter (optional)" />
            </div>
            <div class="row" style="gap:6px;">
              <input name="content" class="input" style="flex:1;" placeholder="Save a quote, highlight, or thought..." required />
              <button type="submit" class="btn btn-primary btn-sm">Add</button>
            </div>
          </form>
        </div>

        <div>
          <div class="row-between">
            <strong>Cover &amp; Page Photos (${attachments.length})</strong>
            <label class="btn btn-sm" style="cursor:pointer;">
              + Upload Photo
              <input id="book-photo-input" type="file" accept="image/*" class="hidden" />
            </label>
          </div>
          <div id="book-photos" class="photo-strip"></div>
        </div>

        <div class="row-between" style="border-top:1px solid var(--border); padding-top:12px; flex-wrap:wrap; gap:8px;">
          <div class="row" style="gap:8px;">
            <button id="delete-book-btn" class="btn btn-danger btn-sm">Delete</button>
            ${
              onCreateReadingTask
                ? `<button id="book-task-btn" class="btn btn-sm">Create Reading Task</button>`
                : ""
            }
          </div>
          <button id="edit-book-btn" class="btn btn-primary btn-sm">Edit Book</button>
        </div>
      </div>
    `);

    const strip = document.getElementById("book-photos");
    for (const att of attachments) {
      const url = await apiFetchBlobUrl(att.file_url);
      if (url && strip) {
        const img = document.createElement("img");
        img.src = url;
        img.alt = att.original_filename;
        img.className = "photo-thumb";
        strip.appendChild(img);
      }
    }

    const reloadModal = async () => {
      await render(container, sidebarExtra);
      await openBookDetailModal(book, container, sidebarExtra);
    };

    document.getElementById("book-progress-form")?.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      const nextPage = Number(fd.get("current_page") || 0);
      await booksApi.updateBook(book.id, {
        current_page: nextPage,
        status: book.status === "to_read" || book.status === "wishlist" ? "reading" : book.status,
      });
      showToast(`Progress saved (page ${nextPage})`);
      await reloadModal();
    });

    document.getElementById("mark-finished-btn")?.addEventListener("click", async () => {
      await booksApi.updateBook(book.id, { status: "finished" });
      showToast("Marked as finished!");
      await reloadModal();
    });

    document.getElementById("add-book-note-form")?.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      const pageRaw = String(fd.get("page_number") || "").trim();
      await booksApi.addNote(book.id, {
        note_type: String(fd.get("note_type") || "quote"),
        page_number: pageRaw ? Number(pageRaw) : null,
        chapter: String(fd.get("chapter") || "").trim(),
        content: String(fd.get("content") || "").trim(),
      });
      showToast("Note added");
      await reloadModal();
    });

    document.querySelectorAll("[data-delete-note]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await booksApi.deleteNote(book.id, btn.dataset.deleteNote);
        showToast("Note deleted");
        await reloadModal();
      });
    });

    document.getElementById("book-photo-input")?.addEventListener("change", async (ev) => {
      const file = ev.target.files?.[0];
      if (!file) return;
      await booksApi.uploadPhoto(book.id, file);
      showToast("Photo uploaded");
      await reloadModal();
    });

    document.getElementById("edit-book-btn")?.addEventListener("click", () => {
      openBookFormModal(book, container, sidebarExtra);
    });

    document.getElementById("book-task-btn")?.addEventListener("click", () => {
      closeModal();
      onCreateReadingTask(book);
    });

    document.getElementById("delete-book-btn")?.addEventListener("click", async () => {
      await booksApi.deleteBook(book.id);
      showToast("Book deleted");
      closeModal();
      await render(container, sidebarExtra);
    });
  }

  return {
    render,
    openBookById: async (bookId, container, sidebarExtra) => {
      state.selectedShelf = "all";
      state.selectedFormat = "";
      state.search = "";
      await render(container, sidebarExtra);
      await openBookDetailModal({ id: bookId }, container, sidebarExtra);
    },
  };
}
