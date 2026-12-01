/**
 * Offline Vault store.
 *
 * Two object stores keep memory low on budget devices:
 *   files  – metadata only (list, search, sort run without touching bytes)
 *   blobs  – the actual file bytes
 *   partials – in-flight bytes for pause/resume across reloads
 *   folders  – user created folders
 */

const DB_NAME = "dwyc-vault";
const DB_VERSION = 1;

export const STORE_FILES = "files";
export const STORE_BLOBS = "blobs";
export const STORE_PARTIALS = "partials";
export const STORE_FOLDERS = "folders";

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is unavailable in this browser."));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_FILES)) {
        const s = db.createObjectStore(STORE_FILES, { keyPath: "id" });
        s.createIndex("url", "url", { unique: false });
        s.createIndex("createdAt", "createdAt", { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_PARTIALS)) {
        db.createObjectStore(STORE_PARTIALS, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_FOLDERS)) {
        db.createObjectStore(STORE_FOLDERS, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Could not open the Vault database."));
  });
  return dbPromise;
}

function tx<T>(
  store: string,
  mode: IDBTransactionMode,
  run: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(store, mode);
        const request = run(t.objectStore(store));
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error("Vault operation failed."));
      }),
  );
}

function txAll<T>(
  stores: string[],
  mode: IDBTransactionMode,
  run: (t: IDBTransaction) => void,
): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(stores, mode);
        run(t);
        t.oncomplete = () => resolve(undefined as T);
        t.onerror = () => reject(t.error ?? new Error("Vault transaction failed."));
        t.onabort = () => reject(t.error ?? new Error("Vault transaction aborted."));
      }),
  );
}

export function uid(prefix = "f"): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}${rand}`;
}

export async function putFileWithBlob<T extends { id: string }>(file: T, blob: Blob): Promise<void> {
  const record = file as unknown as Record<string, unknown>;
  await txAll([STORE_FILES, STORE_BLOBS], "readwrite", (t) => {
    t.objectStore(STORE_FILES).put(record);
    t.objectStore(STORE_BLOBS).put({ id: file.id, blob });
  });
}

export async function listFiles(): Promise<Array<Record<string, unknown>>> {
  const rows = await tx<Array<Record<string, unknown>>>(STORE_FILES, "readonly", (s) => s.getAll());
  return rows ?? [];
}

export async function getBlob(id: string): Promise<Blob | null> {
  const row = await tx<{ id: string; blob: Blob } | undefined>(STORE_BLOBS, "readonly", (s) => s.get(id));
  return row?.blob ?? null;
}

export async function updateFile<T extends object>(
  id: string,
  patch: T,
): Promise<Record<string, unknown> | null> {
  const existing = await tx<Record<string, unknown> | undefined>(STORE_FILES, "readonly", (s) => s.get(id));
  if (!existing) return null;
  const next = { ...existing, ...(patch as Record<string, unknown>) };
  await tx(STORE_FILES, "readwrite", (s) => s.put(next));
  return next;
}

export async function deleteFile(id: string): Promise<void> {
  await txAll([STORE_FILES, STORE_BLOBS, STORE_PARTIALS], "readwrite", (t) => {
    t.objectStore(STORE_FILES).delete(id);
    t.objectStore(STORE_BLOBS).delete(id);
    t.objectStore(STORE_PARTIALS).delete(id);
  });
}

export async function clearAllFiles(): Promise<void> {
  await txAll([STORE_FILES, STORE_BLOBS, STORE_PARTIALS], "readwrite", (t) => {
    t.objectStore(STORE_FILES).clear();
    t.objectStore(STORE_BLOBS).clear();
    t.objectStore(STORE_PARTIALS).clear();
  });
}

export async function findByUrl(url: string): Promise<Record<string, unknown> | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE_FILES, "readonly");
    const idx = t.objectStore(STORE_FILES).index("url");
    const req = idx.get(url);
    req.onsuccess = () => resolve((req.result as Record<string, unknown>) ?? null);
    req.onerror = () => reject(req.error);
  });
}

/* ---------- partial (pause/resume) payloads ---------- */

export async function putPartial(id: string, blob: Blob): Promise<void> {
  await tx(STORE_PARTIALS, "readwrite", (s) => s.put({ id, blob, bytes: blob.size }));
}

export async function getPartial(id: string): Promise<Blob | null> {
  const row = await tx<{ id: string; blob: Blob } | undefined>(STORE_PARTIALS, "readonly", (s) => s.get(id));
  return row?.blob ?? null;
}

export async function deletePartial(id: string): Promise<void> {
  await tx(STORE_PARTIALS, "readwrite", (s) => s.delete(id));
}

/* ---------- folders ---------- */

export async function listFolders(): Promise<Array<Record<string, unknown>>> {
  return (await tx<Array<Record<string, unknown>>>(STORE_FOLDERS, "readonly", (s) => s.getAll())) ?? [];
}

export async function putFolder(folder: Record<string, unknown>): Promise<void> {
  await tx(STORE_FOLDERS, "readwrite", (s) => s.put(folder));
}

export async function deleteFolder(id: string): Promise<void> {
  // Files keep existing but return to the root so nothing is orphaned.
  const files = await listFiles();
  await txAll([STORE_FOLDERS, STORE_FILES], "readwrite", (t) => {
    t.objectStore(STORE_FOLDERS).delete(id);
    const fs = t.objectStore(STORE_FILES);
    for (const f of files) {
      if (f.folderId === id) fs.put({ ...f, folderId: null });
    }
  });
}

export async function storageEstimate(): Promise<{ usage: number; quota: number } | null> {
  if (typeof navigator === "undefined" || !navigator.storage?.estimate) return null;
  const est = await navigator.storage.estimate();
  return { usage: est.usage ?? 0, quota: est.quota ?? 0 };
}

export function revokeObjectUrl(url: string | undefined): void {
  if (url && url.startsWith("blob:")) {
    try {
      URL.revokeObjectURL(url);
    } catch {
      /* already revoked */
    }
  }
}
