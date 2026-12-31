import { useEffect, useMemo, useRef } from "react";
import L from "leaflet";
import { Compass, MapPin } from "lucide-react";
import { apiFetchBlobUrl } from "../../lib/apiClient";
import { useI18n } from "../../lib/i18n";
import type { Attachment, JournalEntry } from "../../types/api";
import { journalEntryLocalDate } from "../../lib/journalTime";

interface JournalMapProps {
  entries: JournalEntry[];
  photosByEntryId: Record<string, Attachment[]>;
  onOpenEntry: (entry: JournalEntry) => void;
}

export function JournalMap({ entries, photosByEntryId, onOpenEntry }: JournalMapProps) {
  const { t } = useI18n();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  const locatedEntries = useMemo(
    () =>
      entries.filter(
        (e) =>
          e.location &&
          Number.isFinite(e.location.latitude) &&
          Number.isFinite(e.location.longitude),
      ),
    [entries],
  );

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, { zoomControl: true }).setView([12.9716, 77.5946], 6);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 18,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);
    markersLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const createdBlobUrls: string[] = [];

    // Group entries by rounded coordinates
    const groups = new Map<string, JournalEntry[]>();
    for (const entry of locatedEntries) {
      const loc = entry.location!;
      const key = `${loc.latitude.toFixed(4)},${loc.longitude.toFixed(4)}`;
      const bucket = groups.get(key) || [];
      bucket.push(entry);
      groups.set(key, bucket);
    }

    const bounds: L.LatLngTuple[] = [];

    groups.forEach((groupEntries) => {
      const loc = groupEntries[0].location!;
      bounds.push([loc.latitude, loc.longitude]);

      const firstPhoto = groupEntries
        .flatMap((e) => photosByEntryId[e.id] || [])
        .find((p) => p.media_type === "PHOTO");

      const badgeHtml =
        groupEntries.length > 1
          ? `<span style="position:absolute;top:-6px;right:-6px;background:#f59e0b;color:#0f172a;font-size:10px;font-weight:700;padding:1px 5px;border-radius:999px;border:2px solid #fff;">${groupEntries.length}</span>`
          : "";

      const makeIcon = (imgUrl?: string) =>
        L.divIcon({
          className: "smruthi-map-marker",
          iconSize: [44, 44],
          iconAnchor: [22, 22],
          html: imgUrl
            ? `<div style="position:relative;width:44px;height:44px;border-radius:14px;overflow:hidden;border:3px solid #fff;box-shadow:0 6px 16px rgba(15,23,42,.35);"><img src="${imgUrl}" style="width:100%;height:100%;object-fit:cover;" />${badgeHtml}</div>`
            : `<div style="position:relative;width:36px;height:36px;border-radius:999px;background:#4f46e5;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:13px;border:3px solid #fff;box-shadow:0 6px 16px rgba(15,23,42,.35);">${groupEntries.length}${badgeHtml}</div>`,
        });

      const marker = L.marker([loc.latitude, loc.longitude], { icon: makeIcon() }).addTo(layer);

      const popupEl = document.createElement("div");
      popupEl.style.minWidth = "190px";
      popupEl.innerHTML = `
        <div style="font-weight:700;font-size:13px;margin-bottom:4px;">${loc.place_name}</div>
        <div style="font-size:11px;color:#64748b;margin-bottom:8px;">${loc.region || ""}</div>
      `;
      groupEntries.slice(0, 5).forEach((entry) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.textContent = `${journalEntryLocalDate(entry)} — ${entry.title || "(Untitled)"}`;
        btn.style.cssText =
          "display:block;width:100%;text-align:left;padding:5px 8px;margin-bottom:4px;border-radius:8px;border:1px solid #e2e8f0;background:#f8fafc;color:#0f172a;font-size:12px;cursor:pointer;";
        btn.onclick = () => onOpenEntry(entry);
        popupEl.appendChild(btn);
      });
      marker.bindPopup(popupEl);

      if (firstPhoto) {
        apiFetchBlobUrl(`/api/media/${encodeURIComponent(firstPhoto.id)}/thumbnail?size=128`)
          .then((url) => {
            if (!url) return;
            createdBlobUrls.push(url);
            marker.setIcon(makeIcon(url));
          })
          .catch(() => {});
      }
    });

    if (bounds.length > 0) {
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 13 });
    }

    return () => {
      createdBlobUrls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [locatedEntries, photosByEntryId, onOpenEntry]);

  function handleFitAll() {
    const map = mapRef.current;
    if (!map || locatedEntries.length === 0) return;
    const pts: L.LatLngTuple[] = locatedEntries.map((e) => [
      e.location!.latitude,
      e.location!.longitude,
    ]);
    map.fitBounds(pts, { padding: [40, 40], maxZoom: 13 });
  }

  return (
    <div className="surface-card overflow-hidden rounded-3xl">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <MapPin className="h-4 w-4 text-amber-500" />
          <span>{locatedEntries.length} {t(locatedEntries.length === 1 ? "map_entry" : "map_entries")}</span>
        </div>
        <button
          type="button"
          onClick={handleFitAll}
          disabled={locatedEntries.length === 0}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-semibold hover:bg-[var(--bg-subtle)] disabled:opacity-50"
        >
          <Compass className="h-3.5 w-3.5" />
          <span>{t("map_fit_all")}</span>
        </button>
      </div>
      <div ref={containerRef} className="h-[62vh] min-h-[380px] w-full" />
    </div>
  );
}
