import { escapeHtml } from "../../core/apiClient.js";
import { searchApi } from "./searchApi.js";

const GROUP_META = [
  { key: "journal", label: "Journal" },
  { key: "record", label: "Records" },
  { key: "book", label: "Books" },
  { key: "book_note", label: "Book Notes & Quotes" },
  { key: "task", label: "Tasks" },
  { key: "habit", label: "Habits" },
];

export function createUniversalSearch({ openModal, closeModal, onSelectHit }) {
  let debounceTimer = null;
  let activeType = "";
  let flatHits = [];
  let selectedIndex = 0;

  function open() {
    activeType = "";
    flatHits = [];
    selectedIndex = 0;

    openModal(`
      <div class="stack" style="gap:12px;">
        <div class="row-between">
          <strong>Universal Search</strong>
          <span class="muted" style="font-size:12px;">↑↓ navigate · Enter open · Esc close</span>
        </div>
        <input
          id="universal-search-input"
          class="input"
          placeholder="Search Journal, Records, Books, Notes, Tasks, Habits..."
          autocomplete="off"
        />
        <div id="universal-search-filters" class="row" style="gap:6px; flex-wrap:wrap;">
          <button class="btn btn-sm btn-primary" data-search-type="">All</button>
          ${GROUP_META.map(
            (g) => `<button class="btn btn-sm" data-search-type="${g.key}">${escapeHtml(g.label)}</button>`
          ).join("")}
        </div>
        <div id="universal-search-results" style="max-height:56vh; overflow-y:auto;">
          <div class="muted" style="padding:12px 4px; font-size:13px;">Start typing to search across all of Smruthi.</div>
        </div>
      </div>
    `);

    const input = document.getElementById("universal-search-input");
    const resultsEl = document.getElementById("universal-search-results");
    const filtersEl = document.getElementById("universal-search-filters");

    const runQuery = async () => {
      const q = input.value.trim();
      if (!q) {
        flatHits = [];
        selectedIndex = 0;
        resultsEl.innerHTML = `<div class="muted" style="padding:12px 4px; font-size:13px;">Start typing to search across all of Smruthi.</div>`;
        return;
      }
      resultsEl.innerHTML = `<div class="muted" style="padding:12px 4px; font-size:13px;">Searching…</div>`;
      try {
        const res = await searchApi.search(q, { types: activeType, limit: 8 });
        renderResults(res, resultsEl);
      } catch (err) {
        resultsEl.innerHTML = `<div class="error-text" style="padding:12px 4px;">${escapeHtml(err.message || "Search failed")}</div>`;
      }
    };

    input.addEventListener("input", () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(runQuery, 180);
    });

    input.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") {
        closeModal();
        return;
      }
      if (!flatHits.length) return;
      if (ev.key === "ArrowDown") {
        ev.preventDefault();
        selectedIndex = (selectedIndex + 1) % flatHits.length;
        highlightSelected(resultsEl);
      } else if (ev.key === "ArrowUp") {
        ev.preventDefault();
        selectedIndex = (selectedIndex - 1 + flatHits.length) % flatHits.length;
        highlightSelected(resultsEl);
      } else if (ev.key === "Enter") {
        ev.preventDefault();
        const hit = flatHits[selectedIndex];
        if (hit) {
          closeModal();
          onSelectHit(hit);
        }
      }
    });

    filtersEl.querySelectorAll("[data-search-type]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeType = btn.dataset.searchType;
        filtersEl.querySelectorAll("[data-search-type]").forEach((b) => {
          b.classList.toggle("btn-primary", b.dataset.searchType === activeType);
        });
        runQuery();
        input.focus();
      });
    });

    input.focus();
  }

  function renderResults(res, resultsEl) {
    flatHits = [];
    selectedIndex = 0;

    if (!res.total) {
      resultsEl.innerHTML = `<div class="muted" style="padding:12px 4px; font-size:13px;">No matches for "${escapeHtml(res.query)}".</div>`;
      return;
    }

    const sections = [];
    for (const meta of GROUP_META) {
      const items = res.groups?.[meta.key] || [];
      if (!items.length) continue;
      const rowsHtml = items
        .map((hit) => {
          const idx = flatHits.length;
          flatHits.push(hit);
          return `
            <button
              type="button"
              class="card"
              data-hit-index="${idx}"
              style="width:100%; text-align:left; padding:10px 12px; cursor:pointer; display:block; margin-bottom:6px;"
            >
              <div class="row-between" style="gap:8px;">
                <strong style="font-size:14px;">${escapeHtml(hit.title)}</strong>
                ${hit.badge ? `<span class="pill pill-muted" style="font-size:11px;">${escapeHtml(hit.badge)}</span>` : ""}
              </div>
              ${hit.subtitle ? `<div class="muted" style="font-size:12px; margin-top:2px;">${escapeHtml(hit.subtitle)}</div>` : ""}
              ${hit.snippet ? `<div style="font-size:12px; margin-top:4px; opacity:0.85;">${escapeHtml(hit.snippet)}</div>` : ""}
            </button>
          `;
        })
        .join("");

      sections.push(`
        <div style="margin-bottom:12px;">
          <div class="muted" style="font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:0.05em; margin-bottom:6px;">
            ${escapeHtml(meta.label)} (${items.length})
          </div>
          ${rowsHtml}
        </div>
      `);
    }

    resultsEl.innerHTML = sections.join("");
    highlightSelected(resultsEl);

    resultsEl.querySelectorAll("[data-hit-index]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const hit = flatHits[Number(btn.dataset.hitIndex)];
        if (hit) {
          closeModal();
          onSelectHit(hit);
        }
      });
    });
  }

  function highlightSelected(resultsEl) {
    resultsEl.querySelectorAll("[data-hit-index]").forEach((btn) => {
      const isSel = Number(btn.dataset.hitIndex) === selectedIndex;
      btn.style.outline = isSel ? "2px solid var(--accent)" : "none";
      if (isSel) btn.scrollIntoView({ block: "nearest" });
    });
  }

  return { open };
}
