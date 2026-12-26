import Dexie, { type Table } from "dexie";
export type ReceiptEvent = { id: string; handoffId: string; versionId: string; facilityId: string; eventType: "receipt"; createdAt: string; syncState: "pending" | "syncing" | "synced" | "failed"; error?: string };
class HandrailDB extends Dexie { receipts!: Table<ReceiptEvent, string>; constructor(){ super("handrail-offline"); this.version(1).stores({ receipts: "id, handoffId, versionId, facilityId, syncState, createdAt" }); } }
export const offlineDb = new HandrailDB();
export async function recordReceipt(input: Omit<ReceiptEvent,"syncState">) { await offlineDb.receipts.put({ ...input, syncState:"pending" }); }
export async function pendingReceipts() { return offlineDb.receipts.where("syncState").anyOf(["pending","failed"]).toArray(); }
