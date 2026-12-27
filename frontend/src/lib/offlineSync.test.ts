import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiGet, apiPost, apiUpload } from "./apiClient";
import { offlineDb, searchOfflineCache } from "./offlineDb";
import { flushOutbox } from "./syncEngine";

describe("Phase 5.9B Offline-First IndexedDB Cache & Sync Outbox", () => {
  beforeEach(async () => {
    await offlineDb.apiCache.clear();
    await offlineDb.syncOutbox.clear();
    vi.restoreAllMocks();
  });

  it("caches online GET responses and falls back to IndexedDB when offline", async () => {
    const sampleEntries = [
      {
        id: "e-1",
        journal_id: "daily",
        title: "Coorg Coffee Estate",
        body: "Misty morning walk through the hills.",
        entry_date: "2026-12-27",
        time_label: "08:15",
        tags: ["travel", "coorg"],
        media: [],
      },
    ];

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(
        new Response(JSON.stringify(sampleEntries), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );

    const onlineResult = await apiGet<typeof sampleEntries>("/api/journal/entries");
    expect(onlineResult).toHaveLength(1);
    expect(onlineResult[0].title).toBe("Coorg Coffee Estate");

    // Simulate offline network error
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));

    const offlineResult = await apiGet<typeof sampleEntries>("/api/journal/entries");
    expect(offlineResult).toHaveLength(1);
    expect(offlineResult[0].id).toBe("e-1");

    // Offline universal search finds the cached journal entry
    const searchRes = await searchOfflineCache("Coorg");
    expect(searchRes.total).toBe(1);
    expect(searchRes.groups.journal?.[0].id).toBe("e-1");
  });

  it("queues offline POST mutations with client UUID, updates cache optimistically, and drains FIFO on reconnect", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Offline")));

    const created = await apiPost<{ id: string; title: string }>("/api/journal/entries", {
      journal_id: "daily",
      title: "Flight Mode Note",
      body: "Captured at 35,000 feet.",
      entry_date: "2026-12-27",
      time_label: "10:00",
      tags: ["flight"],
    });

    expect(created.id).toMatch(/^entry-/);
    expect(await offlineDb.syncOutbox.count()).toBe(1);

    // Optimistic cache contains the offline entry immediately
    const cached = await apiGet<{ id: string; title: string }[]>("/api/journal/entries");
    expect(cached.some((e) => e.id === created.id && e.title === "Flight Mode Note")).toBe(true);

    // Queue an offline photo upload as well
    const fd = new FormData();
    fd.append("file", new Blob(["fake-jpeg-bytes"], { type: "image/jpeg" }), "photo.jpg");
    fd.append("entity_type", "journal_entry");
    fd.append("entity_id", created.id);
    await apiUpload("/api/media/upload", fd);

    expect(await offlineDb.syncOutbox.count()).toBe(2);

    // Reconnect and flush FIFO outbox
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(created), { status: 201 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: "att-1" }), { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);

    const flushRes = await flushOutbox();
    expect(flushRes.synced).toBe(2);
    expect(flushRes.remaining).toBe(0);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/journal/entries");
    expect(fetchMock.mock.calls[1][0]).toBe("/api/media/upload");
  });
});
