export interface PendingOfflineDispense {
  clientTxId: string;
  stationId: string;
  authorizationId: string;
  farmerId: string;
  farmerName: string;
  farmerCode: string;
  fuelType: string;
  quantityLiters: number;
  notes?: string;
  createdAt: string;
}

export interface PreservedRecordsResult {
  records: PendingOfflineDispense[];
  storageError: string | null;
}

export interface StorageLike {
  getItem(key: string): string | null;
}

export const INVALID_CLIENT_TX_ID_WARNING =
  'One or more local offline records have a missing or invalid transaction ID and were excluded from display.';

function isValidClientTxId(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function mergeAndDeduplicatePreservedRecords(params: {
  stationId: string;
  idbRecords?: unknown[];
  lsRecords?: unknown[];
  existingWarning?: string | null;
}): PreservedRecordsResult {
  const { stationId, idbRecords = [], lsRecords = [], existingWarning = null } = params;
  if (!stationId) {
    return { records: [], storageError: existingWarning };
  }

  const byId = new Map<string, PendingOfflineDispense>();
  let hasInvalidId = false;

  const ingest = (list: unknown[]) => {
    for (const raw of list) {
      if (!raw || typeof raw !== 'object') continue;
      const item = raw as Record<string, unknown>;
      // Enforce strict station isolation before inspecting/merging
      if (item.stationId !== stationId) continue;

      if (!isValidClientTxId(item.clientTxId)) {
        hasInvalidId = true;
        continue;
      }

      const normalizedId = item.clientTxId.trim();
      if (!byId.has(normalizedId)) {
        byId.set(normalizedId, {
          ...(item as unknown as PendingOfflineDispense),
          clientTxId: normalizedId,
        });
      }
    }
  };

  ingest(idbRecords);
  ingest(lsRecords);

  const warnings = [existingWarning, hasInvalidId ? INVALID_CLIENT_TX_ID_WARNING : null].filter(
    (w): w is string => Boolean(w)
  );

  return {
    records: Array.from(byId.values()),
    storageError: warnings.length > 0 ? warnings.join(' ') : null,
  };
}

export function readPreservedFromLocalStorage(
  stationId: string,
  storage?: StorageLike | null
): PreservedRecordsResult {
  if (!stationId || !storage) {
    return { records: [], storageError: null };
  }

  const key = `irfa_offline_queue_${stationId}`;
  let raw: string | null = null;
  try {
    raw = storage.getItem(key);
  } catch {
    return {
      records: [],
      storageError:
        'Unable to access local browser storage. Existing offline records were not modified.',
    };
  }

  if (!raw) {
    return { records: [], storageError: null };
  }

  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return {
        records: [],
        storageError:
          'Local offline storage format is invalid. Existing raw data was preserved for recovery.',
      };
    }
    return mergeAndDeduplicatePreservedRecords({
      stationId,
      lsRecords: parsed,
    });
  } catch {
    return {
      records: [],
      storageError:
        'Local offline storage appears corrupted. Existing raw data was preserved for recovery.',
    };
  }
}
