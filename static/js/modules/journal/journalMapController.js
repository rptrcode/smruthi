import { renderJournalMap, createMapPopup, createPhotoMarker } from "./journalMapView.js";
import { journalApi } from "./journalApi.js";

/** Group valid saved coordinates without merging distinct locations by name. */
export function groupMapEntries(entries) {
  const groups = new Map();
  for (const entry of entries) {
    const location = entry.location;
    if (entry.trashed_at_ms != null || !location) continue;
    const { latitude, longitude } = location;
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
        Math.abs(latitude) > 90 || Math.abs(longitude) > 180) continue;
    const key = `${latitude},${longitude}`;
    if (!groups.has(key)) groups.set(key, { latitude, longitude, entries: [] });
    groups.get(key).entries.push(entry);
  }
  return [...groups.values()];
}

/** Coordinate the map library and the Journal view lifecycle. */
export function createJournalMapController({ loadLeaflet = () =>
  import("https://unpkg.com/leaflet@1.9.4/dist/leaflet-src.esm.js") } = {}) {
  let dispose = () => {};
  let generation = 0;

  async function render(panel, entries, openEntry) {
    dispose();
    const current = ++generation;
    const groups = groupMapEntries(entries);
    panel.innerHTML = renderJournalMap(groups.reduce((count, group) => count + group.entries.length, 0));
    if (!groups.length) return;
    const status = panel.querySelector("[data-map-status]");
    try {
      const leaflet = await loadLeaflet();
      if (current !== generation || !panel.isConnected) return;
      const map = leaflet.map(panel.querySelector("[data-map-canvas]"));
      const urls = new Set();
      let disposed = false;
      const cleanup = () => {
        if (disposed) return;
        disposed = true;
        observer.disconnect();
        map.remove();
        for (const url of urls) URL.revokeObjectURL(url);
        urls.clear();
      };
      const observer = new MutationObserver(() => { if (!panel.isConnected) cleanup(); });
      observer.observe(panel.parentElement, { childList: true });
      dispose = cleanup;
      const attachments = journalApi.listCalendarPhotos().catch((error) => {
        console.warn("Journal map photos unavailable", error);
        status.textContent = "Photo previews unavailable. Location markers are still shown.";
        return [];
      });
      const tiles = leaflet.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
      }).addTo(map);
      tiles.on("tileerror", () => { status.textContent = "Some map tiles could not load. Check your connection."; });
      for (const group of groups) {
        const marker = leaflet.circleMarker([group.latitude, group.longitude], { radius: 10 })
          .addTo(map)
          .bindPopup(createMapPopup(group.entries, openEntry));
        attachments.then(async (photos) => {
          const entriesById = new Map(group.entries.map((entry) => [entry.id, entry]));
          const previews = [];
          for (const photo of photos.filter((item) => entriesById.has(item.entity_id))) {
            if (current !== generation || !panel.isConnected) return;
            try {
              const url = await journalApi.photoPreview(photo.id);
              if (!url) continue;
              if (current !== generation || !panel.isConnected) { URL.revokeObjectURL(url); return; }
              urls.add(url);
              previews.push({ url, label: photo.caption || photo.original_filename, entry: entriesById.get(photo.entity_id) });
            } catch (error) { console.warn("Could not load map photo", photo.id, error); }
          }
          if (!previews.length || current !== generation || !panel.isConnected) return;
          map.removeLayer(marker);
          leaflet.marker([group.latitude, group.longitude], {
            icon: leaflet.divIcon({ html: createPhotoMarker(previews[0], previews.length), className: "", iconSize: [52, 52], iconAnchor: [26, 26] }),
            alt: previews[0].label,
          }).addTo(map).bindPopup(createMapPopup(group.entries, openEntry, previews), { maxHeight: 300 });
        });
      }
      const bounds = leaflet.latLngBounds(groups.map((group) => [group.latitude, group.longitude]));
      const fit = () => map.fitBounds(bounds, { padding: [32, 32], maxZoom: 14 });
      panel.querySelector("[data-map-fit]").addEventListener("click", fit);
      fit();
      status.textContent = "Select a marker to open its journal entries.";
    } catch (error) {
      if (current === generation && panel.isConnected) {
        console.warn("Journal map could not load", error);
        status.textContent = "Map unavailable. Check your connection and reopen Map to retry.";
      }
    }
  }
  return { render };
}
