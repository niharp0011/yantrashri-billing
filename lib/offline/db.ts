import Dexie, { Table } from 'dexie';

export interface QueuedInvoice {
  id?: number;
  tempId: string;
  invoicePayload: any;
  createdAt: Date;
  status: 'PENDING' | 'SYNCED' | 'FAILED';
  errorMessage?: string;
}

export class OfflinePOSDatabase extends Dexie {
  queuedInvoices!: Table<QueuedInvoice>;

  constructor() {
    super('YantrashriPOSOfflineDB');
    this.version(1).stores({
      queuedInvoices: '++id, tempId, status, createdAt',
    });
  }
}

export const offlineDb = new OfflinePOSDatabase();

export async function queueInvoiceOffline(payload: any): Promise<number> {
  const tempId = `OFFLINE-${Date.now()}`;
  return await offlineDb.queuedInvoices.add({
    tempId,
    invoicePayload: payload,
    createdAt: new Date(),
    status: 'PENDING',
  });
}

export async function getPendingInvoices(): Promise<QueuedInvoice[]> {
  return await offlineDb.queuedInvoices.where('status').equals('PENDING').toArray();
}
