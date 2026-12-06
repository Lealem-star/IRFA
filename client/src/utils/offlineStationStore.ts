import api from '../services/api';
import {
  mergeAndDeduplicatePreservedRecords,
  PendingOfflineDispense,
  PreservedRecordsResult,
  readPreservedFromLocalStorage,
} from './offlineRecordReader';

export type { PendingOfflineDispense, PreservedRecordsResult };

export interface OfflineAuthorizationItem {
  id: string;
  authCode: string;
  fuelTypeId: string;
  fuelType: string;
  fuelTypeCode: string;
  authorizedLiters: number;
  consumedLiters: number;
  remainingLiters: number;
  monthlyRemainingLiters: number;
  validFrom: string;
  validTo: string;
  stationName: string;
  stationCode: string;
}

export interface OfflineRosterEntry {
  qrToken: string;
  cardSerialNumber: string;
  farmer: {
    id: string;
    farmerCode: string;
    fullName: string;
    phone: string;
    photoUrl?: string | null;
    kebele: string;
    subCity: string;
    subCityId: string;
    landSize?: number;
    waterSource?: string;
    pumpFuelType?: string;
    pumpHorsepower?: number;
  };
  availableAuthorizations: OfflineAuthorizationItem[];
}

export interface OfflineRosterCache {
  cachedAt: string;
  stationId: string;
  items: OfflineRosterEntry[];
}

export async function loadPreservedOfflineRecordsSafe(
  stationId: string
): Promise<PreservedRecordsResult> {
  if (!stationId) {
    return { records: [], storageError: null };
  }
  try {
    const db = await openOfflineDb();
    const all = await new Promise<PendingOfflineDispense[]>((resolve, reject) => {
      const tx = db.transaction(STORE_QUEUE, 'readonly');
      const req = tx.objectStore(STORE_QUEUE).getAll();
      req.onsuccess = () => resolve((req.result as PendingOfflineDispense[]) || []);
      req.onerror = () => reject(req.error);
    });
    const lsFallback = readPreservedFromLocalStorage(
      stationId,
      typeof localStorage !== 'undefined' ? localStorage : null
    );
    return mergeAndDeduplicatePreservedRecords({
      stationId,
      idbRecords: all,
      lsRecords: lsFallback.records,
      existingWarning: lsFallback.storageError,
    });
  } catch {
    const lsFallback = readPreservedFromLocalStorage(
      stationId,
      typeof localStorage !== 'undefined' ? localStorage : null
    );
    if (lsFallback.storageError) return lsFallback;
    return {
      records: lsFallback.records,
      storageError:
        lsFallback.records.length === 0
          ? 'IndexedDB is unavailable; local offline storage could not be opened.'
          : null,
    };
  }
}

export async function getPendingDispenses(stationId: string): Promise<PendingOfflineDispense[]> {
  const res = await loadPreservedOfflineRecordsSafe(stationId);
  return res.records;
}

const DB_NAME = 'irfa_station_offline_db';
const DB_VERSION = 1;
const STORE_ROSTER = 'roster';
const STORE_QUEUE = 'pending_dispenses';

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_ROSTER)) {
        db.createObjectStore(STORE_ROSTER, { keyPath: 'stationId' });
      }
      if (!db.objectStoreNames.contains(STORE_QUEUE)) {
        db.createObjectStore(STORE_QUEUE, { keyPath: 'clientTxId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveOfflineRoster(stationId: string, cachedAt: string, items: OfflineRosterEntry[]): Promise<void> {
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_ROSTER, 'readwrite');
      tx.objectStore(STORE_ROSTER).put({ stationId, cachedAt, items });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    localStorage.setItem(`irfa_offline_roster_${stationId}`, JSON.stringify({ stationId, cachedAt, items }));
  }
}

export async function loadOfflineRoster(stationId: string): Promise<OfflineRosterCache | null> {
  try {
    const db = await openOfflineDb();
    return await new Promise<OfflineRosterCache | null>((resolve, reject) => {
      const tx = db.transaction(STORE_ROSTER, 'readonly');
      const req = tx.objectStore(STORE_ROSTER).get(stationId);
      req.onsuccess = () => resolve((req.result as OfflineRosterCache) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    const raw = localStorage.getItem(`irfa_offline_roster_${stationId}`);
    return raw ? (JSON.parse(raw) as OfflineRosterCache) : null;
  }
}

export async function enqueueOfflineDispense(item: PendingOfflineDispense): Promise<void> {
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_QUEUE, 'readwrite');
      tx.objectStore(STORE_QUEUE).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const existing = await getPendingDispenses(item.stationId);
    existing.push(item);
    localStorage.setItem(`irfa_offline_queue_${item.stationId}`, JSON.stringify(existing));
  }
}

export async function removePendingDispenses(stationId: string, clientTxIds: string[]): Promise<void> {
  if (clientTxIds.length === 0) return;
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_QUEUE, 'readwrite');
      const store = tx.objectStore(STORE_QUEUE);
      for (const id of clientTxIds) {
        store.delete(id);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const existing = await getPendingDispenses(stationId);
    const idSet = new Set(clientTxIds);
    const remaining = existing.filter((i) => !idSet.has(i.clientTxId));
    localStorage.setItem(`irfa_offline_queue_${stationId}`, JSON.stringify(remaining));
  }
}

export async function refreshStationOfflineRoster(stationId: string): Promise<OfflineRosterCache | null> {
  if (!navigator.onLine) return loadOfflineRoster(stationId);
  const res = await api.get('/transactions/offline-roster');
  if (res.data?.success) {
    const items = (res.data.items || []) as OfflineRosterEntry[];
    const cachedAt = res.data.cachedAt || new Date().toISOString();
    await saveOfflineRoster(stationId, cachedAt, items);
    return { stationId, cachedAt, items };
  }
  return null;
}

export {
  canAttemptPhysicalDispense,
  OFFLINE_DISPENSE_DISABLED_MESSAGE,
} from './offlineDispenseGuard';

export async function syncStationOfflineQueue(stationId: string): Promise<{
  synced: number;
  failed: number;
  remaining: number;
}> {
  const pending = await getPendingDispenses(stationId);
  if (pending.length === 0) {
    return { synced: 0, failed: 0, remaining: 0 };
  }

  const res = await api.post('/transactions/sync', {
    items: pending.map((p) => ({
      clientTxId: p.clientTxId,
      authorizationId: p.authorizationId,
      quantityLiters: p.quantityLiters,
      notes: p.notes,
    })),
  });

  const results: Array<{ clientTxId: string; status: 'SYNCED' | 'REPLAYED' | 'FAILED' }> =
    res.data?.results || [];
  const resolvedIds = results
    .filter((r) => r.status === 'SYNCED' || r.status === 'REPLAYED')
    .map((r) => r.clientTxId);
  const failedCount = results.filter((r) => r.status === 'FAILED').length;

  await removePendingDispenses(stationId, resolvedIds);
  const remaining = await getPendingDispenses(stationId);
  return {
    synced: resolvedIds.length,
    failed: failedCount,
    remaining: remaining.length,
  };
}
