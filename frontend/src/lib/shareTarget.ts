export interface SharedDraft {
  title: string;
  text: string;
  url: string;
  files: File[];
}

/** Read and immediately clear any pending Android Share Sheet draft stored by sw.ts. */
export function consumeSharedDraft(): Promise<SharedDraft | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const req = indexedDB.open("smruthi_share_v1", 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("drafts")) {
        db.createObjectStore("drafts");
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction("drafts", "readwrite");
      const store = tx.objectStore("drafts");
      const getReq = store.get("latest");
      getReq.onsuccess = () => {
        const raw = getReq.result as
          | { title?: string; text?: string; url?: string; files?: { name: string; type: string; blob: Blob }[] }
          | undefined;
        store.delete("latest");
        db.close();
        if (!raw) {
          resolve(null);
          return;
        }
        const files = (raw.files || []).map((f) => new File([f.blob], f.name, { type: f.type }));
        resolve({
          title: raw.title || "",
          text: raw.text || "",
          url: raw.url || "",
          files,
        });
      };
      getReq.onerror = () => {
        db.close();
        resolve(null);
      };
    };
    req.onerror = () => resolve(null);
  });
}
