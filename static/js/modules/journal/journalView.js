import { escapeHtml } from "../../core/apiClient.js";

export function renderEditEntryForm({ entry, books, tags }) {
  return `<h2>Edit Journal Entry</h2>
    <form id="edit-entry-form" class="stack">
      <select name="journal_id" class="select">
        ${books.map((book) => `<option value="${escapeHtml(book.id)}" ${book.id === entry.journal_id ? "selected" : ""}>${escapeHtml(book.name)}</option>`).join("")}
      </select>
      <input name="title" class="input" placeholder="Title or idea..." value="${escapeHtml(entry.title)}" required />
      <div id="edit-entry-city"></div>
      <textarea name="body" class="textarea" placeholder="Write your thoughts...">${escapeHtml(entry.body)}</textarea>
      <div class="row">
        <input name="entry_date" type="date" class="input" style="flex:1;" value="${escapeHtml(entry.entry_date)}" required />
        <input name="tags" class="input" style="flex:1;" placeholder="Tags (comma-separated)" value="${escapeHtml(tags)}" />
      </div>
      <div class="row-between">
        <button type="button" id="cancel-edit-btn" class="btn btn-ghost">Cancel</button>
        <button type="submit" class="btn btn-primary">Save Changes</button>
      </div>
    </form>`;
}

export function renderNewEntryForm({ books, date, time }) {
  return `<h2>New Journal Entry</h2>
    <form id="entry-form" class="stack">
      <select name="journal_id" class="select">
        ${books.map((book) => `<option value="${escapeHtml(book.id)}">${escapeHtml(book.name)}</option>`).join("")}
      </select>
      <input name="title" class="input" placeholder="Title or idea..." required />
      <textarea name="body" class="textarea" placeholder="Write your thoughts..."></textarea>
      <div class="row">
        <label class="stack" style="flex:1;">Date<input name="entry_date" type="date" class="input" value="${escapeHtml(date)}" required /></label>
        <label class="stack" style="flex:1;">Time<input name="entry_time" type="time" class="input" value="${escapeHtml(time)}" required /></label>
      </div>
      <input name="tags" class="input" placeholder="Tags (comma-separated)" />
      <div class="row-between">
        <button type="button" class="btn btn-ghost" data-close-modal>Cancel</button>
        <button type="submit" class="btn btn-primary">Save Entry</button>
      </div>
    </form>`;
}

export function renderEntryLocation(location) {
  if (!location) return "";
  const label = [location.place_name, location.region].filter(Boolean).join(", ");
  return `<div class="muted">Location: ${escapeHtml(label)}</div>`;
}

const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function renderJournalCalendar({ title, offset, days }) {
  return `
    <section class="card stack journal-calendar" aria-label="Journal Calendar">
      <div class="row-between journal-calendar-header">
        <h2 aria-live="polite">${escapeHtml(title)}</h2>
        <div class="row" role="group" aria-label="Calendar month">
          <button type="button" class="btn btn-sm" data-calendar-step="-1" aria-label="Previous month">‹</button>
          <button type="button" class="btn btn-sm" data-calendar-step="today">Today</button>
          <button type="button" class="btn btn-sm" data-calendar-step="1" aria-label="Next month">›</button>
        </div>
      </div>
      <div class="journal-calendar-grid">
        ${weekdays.map((day) => `<span class="journal-calendar-weekday">${day}</span>`).join("")}
        ${'<span class="journal-calendar-blank" aria-hidden="true"></span>'.repeat(offset)}
        ${days.map(renderCalendarTile).join("")}
      </div>
      <div class="muted" data-calendar-photo-status hidden>Photo previews are unavailable right now.</div>
    </section>`;
}

function renderCalendarTile({ day, key, count, label, isToday }) {
  const currentDate = isToday ? 'aria-current="date"' : "";
  if (!count) {
    return `<span class="journal-calendar-tile" ${currentDate} aria-label="${escapeHtml(label)}">
      <span class="journal-calendar-day">${day}</span>
    </span>`;
  }
  const countLabel = count === 1 ? "1 entry" : `${count} entries`;
  return `<button type="button" class="journal-calendar-tile journal-calendar-entry"
    data-calendar-date="${key}" ${currentDate} aria-label="${escapeHtml(`${label}, ${countLabel}`)}">
    <img class="journal-calendar-photo" data-calendar-photo="${key}" alt="" hidden />
    <span class="journal-calendar-day">${day}</span>
    <span class="journal-calendar-count" aria-hidden="true">${count}</span>
  </button>`;
}

export function renderCalendarDay(dateLabel, entries) {
  return `<div class="stack">
    <div class="row-between">
      <h2>${escapeHtml(dateLabel)}</h2>
      <button type="button" class="btn btn-ghost btn-sm" data-close-modal>Close</button>
    </div>
    ${entries.map((entry, index) => `
      <button type="button" class="btn" data-calendar-entry-index="${index}">
        ${escapeHtml(entry.title || "(Untitled)")}
      </button>`).join("")}
  </div>`;
}

export function renderEntryList(entries) {
  if (!entries.length) {
    return '<div class="empty-card">No journal entries match. Create one to start capturing notes and ideas.</div>';
  }

  const cards = entries.map((entry) => {
    const body = entry.body || "";
    const tags = (entry.tags || []).map((tag) =>
      `<span class="pill pill-muted">#${escapeHtml(tag)}</span>`).join("");
    return `
      <article class="card stack" data-entry-id="${escapeHtml(entry.id)}" style="cursor:pointer;">
        <div class="row-between">
          <span class="pill">${escapeHtml(entry.entry_date)}</span>
          <span class="muted">${escapeHtml(entry.time_label)}</span>
        </div>
        <strong>${escapeHtml(entry.title || "(Untitled)")}</strong>
        ${renderEntryLocation(entry.location)}
        <div class="muted">${escapeHtml(body.slice(0, 160))}${body.length > 160 ? "…" : ""}</div>
        ${tags ? `<div class="row">${tags}</div>` : ""}
      </article>`;
  }).join("");
  return `<div class="entries-grid">${cards}</div>`;
}

export function renderJournalTrash(entries) {
  if (!entries.length) return '<div class="empty-card">Trash is empty.</div>';
  return `<div class="entries-grid">
    ${entries.map((entry) => `
      <article class="card stack">
        <strong>${escapeHtml(entry.title || "(Untitled)")}</strong>
        <div class="muted">${escapeHtml(entry.entry_date)}</div>
        <div>${escapeHtml((entry.body || "").slice(0, 160))}</div>
        <div><button type="button" class="btn btn-sm" data-restore-entry="${escapeHtml(entry.id)}">Restore</button></div>
      </article>`).join("")}
  </div>`;
}
