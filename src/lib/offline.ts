export type PendingAcknowledgement = {
  eventId: string;
  handoffId: string;
  version: number;
  queuedAt: string;
};

const DB_NAME = "handrail-offline";
const STORE = "pending-acknowledgements";
const DB_VERSION = 1;

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("Offline storage is unavailable in this browser."));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "eventId" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open offline storage."));
  });
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Offline storage request failed."));
  });
}

export async function queueAcknowledgement(
  handoffId: string,
  version: number,
): Promise<PendingAcknowledgement> {
  const db = await openDatabase();
  try {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    const all = await requestResult(store.getAll() as IDBRequest<PendingAcknowledgement[]>);
    const existing = all.find((item) => item.handoffId === handoffId && item.version === version);
    if (existing) return existing;
    const item: PendingAcknowledgement = {
      eventId: crypto.randomUUID(),
      handoffId,
      version,
      queuedAt: new Date().toISOString(),
    };
    await requestResult(store.add(item));
    return item;
  } finally {
    db.close();
  }
}

export async function getPendingAcknowledgements(): Promise<PendingAcknowledgement[]> {
  const db = await openDatabase();
  try {
    const tx = db.transaction(STORE, "readonly");
    return await requestResult(tx.objectStore(STORE).getAll() as IDBRequest<PendingAcknowledgement[]>);
  } finally {
    db.close();
  }
}

export async function removePendingAcknowledgement(eventId: string): Promise<void> {
  const db = await openDatabase();
  try {
    const tx = db.transaction(STORE, "readwrite");
    await requestResult(tx.objectStore(STORE).delete(eventId));
  } finally {
    db.close();
  }
}

export function notifySyncQueueChanged(): void {
  window.dispatchEvent(new Event("handrail:sync-queue-changed"));
}
