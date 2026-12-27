/** Render the map shell from prepared presentation state. */
export function renderJournalMap(count) {
  if (!count) return '<div class="empty-card">No saved locations match. Entries with locations will appear here after syncing.</div>';
  return `<section class="card stack journal-map" aria-label="Journal map">
    <div class="row-between"><span>${count} located entries</span>
      <button type="button" class="btn btn-sm" data-map-fit>Fit all</button></div>
    <div class="muted" role="status" data-map-status>Loading map…</div>
    <div class="journal-map-canvas" data-map-canvas aria-label="Saved journal locations"></div>
    <div class="muted">Map tiles load from OpenStreetMap for the area you view.</div>
  </section>`;
}

/** Use text nodes so journal content cannot inject popup markup. */
export function createMapPopup(entries, onOpenEntry, photos = []) {
  const popup = document.createElement("div");
  popup.className = "stack";
  for (const photo of photos) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "journal-map-photo-button";
    const image = document.createElement("img");
    image.src = photo.url;
    image.alt = photo.label;
    image.className = "journal-map-photo";
    button.append(image);
    button.addEventListener("click", () => onOpenEntry(photo.entry));
    popup.append(button);
  }
  for (const entry of entries) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn btn-sm";
    button.textContent = `${entry.entry_date} · ${entry.title || "(Untitled)"}`;
    button.addEventListener("click", () => onOpenEntry(entry));
    popup.append(button);
  }
  return popup;
}

export function createPhotoMarker(photo, count) {
  const marker = document.createElement("div");
  marker.className = "journal-map-photo-marker";
  const image = document.createElement("img");
  image.src = photo.url;
  image.alt = photo.label;
  const badge = document.createElement("span");
  badge.textContent = String(count);
  marker.append(image, badge);
  return marker;
}
