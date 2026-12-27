import { journalApi } from "./journalApi.js";
import { renderJournalCalendar } from "./journalView.js";

const monthFormat = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" });
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "full" });

export function journalDateKey(date) {
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function groupEntriesByDate(entries) {
  const grouped = new Map();
  for (const entry of entries) {
    if (!grouped.has(entry.entry_date)) grouped.set(entry.entry_date, []);
    grouped.get(entry.entry_date).push(entry);
  }
  return grouped;
}

async function loadPhotoPreviews(calendar, entriesByDate, photos) {
  const firstPhotoByEntry = new Map();
  for (const photo of photos) {
    if (!firstPhotoByEntry.has(photo.entity_id)) firstPhotoByEntry.set(photo.entity_id, photo);
  }

  await Promise.allSettled([...calendar.querySelectorAll("[data-calendar-photo]")].map(async (image) => {
    if (!image.isConnected) return;
    const entries = entriesByDate.get(image.dataset.calendarPhoto);
    const photo = entries.find((entry) => firstPhotoByEntry.has(entry.id));
    if (!photo) return;
    const url = await journalApi.photoPreview(firstPhotoByEntry.get(photo.id).id, 256);
    if (!url) return;
    try {
      if (!image.isConnected) return;
      image.src = url;
      await image.decode();
      image.hidden = false;
    } finally {
      URL.revokeObjectURL(url);
    }
  }));
}

export function createJournalCalendarController() {
  let displayedMonth;

  function render(panel, entries, openDay) {
    const today = new Date();
    displayedMonth ??= new Date(today.getFullYear(), today.getMonth(), 1);
    const entriesByDate = groupEntriesByDate(entries);
    const photos = journalApi.listCalendarPhotos().catch(() => null);

    function renderMonth(focusStep) {
      const year = displayedMonth.getFullYear();
      const month = displayedMonth.getMonth();
      const todayKey = journalDateKey(today);
      const days = Array.from({ length: new Date(year, month + 1, 0).getDate() }, (_, index) => {
        const day = index + 1;
        const date = new Date(year, month, day);
        const key = journalDateKey(date);
        const count = entriesByDate.get(key)?.length ?? 0;
        const label = dateFormat.format(date);
        return { day, key, count, label, isToday: key === todayKey };
      });

      panel.innerHTML = renderJournalCalendar({
        title: monthFormat.format(displayedMonth),
        offset: displayedMonth.getDay(),
        days,
      });
      const calendar = panel.firstElementChild;
      for (const button of calendar.querySelectorAll("[data-calendar-step]")) {
        button.addEventListener("click", () => {
          const step = button.dataset.calendarStep;
          displayedMonth = step === "today"
            ? new Date(today.getFullYear(), today.getMonth(), 1)
            : new Date(year, month + Number(step), 1);
          renderMonth(step);
        });
        if (button.dataset.calendarStep === focusStep) button.focus();
      }
      for (const button of calendar.querySelectorAll("[data-calendar-date]")) {
        button.addEventListener("click", () => {
          const day = days.find((item) => item.key === button.dataset.calendarDate);
          openDay(day.label, entriesByDate.get(day.key));
        });
      }
      photos.then((attachments) => {
        if (!calendar.isConnected) return;
        if (attachments) {
          loadPhotoPreviews(calendar, entriesByDate, attachments);
        } else {
          calendar.querySelector("[data-calendar-photo-status]").hidden = false;
        }
      });
    }

    renderMonth();
  }

  return { render };
}
