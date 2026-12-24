export type PendingAcknowledgement = {
  eventId: string;
  actorId: string;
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

export async function queueAcknowledgement(
  handoffId: string,
  version: number,
  actorId: string,
): Promise<PendingAcknowledgement> {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      const store = tx.objectStore(STORE);
      let result: PendingAcknowledgement | null = null;
      const request = store.getAll();
      request.onsuccess = () => {
        const items = request.result as PendingAcknowledgement[];
        result = items.find((item) => item.handoffId === handoffId && item.version === version && item.actorId === actorId) ?? null;
        if (!result) {
          result = {
            eventId: crypto.randomUUID(),
            actorId,
            handoffId,
            version,
            queuedAt: new Date().toISOString(),
          };
          store.add(result);
        }
      };
      request.onerror = () => reject(request.error ?? new Error("Could not inspect the offline queue."));
      tx.oncomplete = () => {
        if (result) resolve(result);
        else reject(new Error("Could not save the offline acknowledgement."));
      };
      tx.onerror = () => reject(tx.error ?? new Error("Could not save the offline acknowledgement."));
      tx.onabort = () => reject(tx.error ?? new Error("Offline acknowledgement transaction was cancelled."));
    });
  } finally {
    db.close();
  }
}

export async function getPendingAcknowledgements(): Promise<PendingAcknowledgement[]> {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const request = tx.objectStore(STORE).getAll();
      let result: PendingAcknowledgement[] = [];
      request.onsuccess = () => { result = request.result as PendingAcknowledgement[]; };
      request.onerror = () => reject(request.error ?? new Error("Could not read the offline queue."));
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error ?? new Error("Could not read the offline queue."));
    });
  } finally {
    db.close();
  }
}

export async function removePendingAcknowledgement(eventId: string): Promise<void> {
  const db = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).delete(eventId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Could not update the offline queue."));
      tx.onabort = () => reject(tx.error ?? new Error("Offline queue update was cancelled."));
    });
  } finally {
    db.close();
  }
}

export function notifySyncQueueChanged(): void {
  window.dispatchEvent(new Event("handrail:sync-queue-changed"));
}
