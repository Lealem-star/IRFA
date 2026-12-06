import test from 'node:test';
import assert from 'node:assert/strict';
import { DiscrepancyStatus, UserRole } from '@prisma/client';
import {
  MAX_RECONCILIATION_BATCH_SIZE,
  reportHistoricalEnvelopeSchema,
} from '../src/validators/reconciliation.validator.js';
import {
  getDiscrepancyDetail,
  listDiscrepancies,
  ReconciliationError,
  recordAgricultureFindings,
  reportHistoricalDiscrepancyItem,
  reviewDiscrepancy,
} from '../src/services/reconciliation.service.js';
import { reportHistoricalDiscrepancies } from '../src/controllers/reconciliation.controller.js';

function createQuotaGuardedTx(overrides: Record<string, any> = {}) {
  const forbiddenWrite = (model: string, op: string) => () => {
    throw new Error(`FORBIDDEN_QUOTA_MUTATION: ${model}.${op} must never be called in reconciliation`);
  };
  return {
    fuelTransaction: {
      create: forbiddenWrite('fuelTransaction', 'create'),
      update: forbiddenWrite('fuelTransaction', 'update'),
      upsert: forbiddenWrite('fuelTransaction', 'upsert'),
    },
    monthlyAllocation: {
      create: forbiddenWrite('monthlyAllocation', 'create'),
      update: forbiddenWrite('monthlyAllocation', 'update'),
      updateMany: forbiddenWrite('monthlyAllocation', 'updateMany'),
    },
    fuelAuthorization: {
      findFirst: async () => null,
      create: forbiddenWrite('fuelAuthorization', 'create'),
      update: forbiddenWrite('fuelAuthorization', 'update'),
      updateMany: forbiddenWrite('fuelAuthorization', 'updateMany'),
    },
    ...overrides,
  };
}

test('Step B: batch envelope rejects > 100 items with validation error and controller returns HTTP 400', async () => {
  const items = Array.from({ length: MAX_RECONCILIATION_BATCH_SIZE + 1 }, (_, i) => ({
    clientTxId: `tx-${i}`,
    farmerCode: 'FRM-001',
    farmerName: 'Abebe',
    fuelType: 'Diesel',
    quantityLiters: 10,
  }));

  const parsed = reportHistoricalEnvelopeSchema.safeParse({ items });
  assert.equal(parsed.success, false);

  let statusCode = 0;
  let jsonBody: any = null;
  const req: any = {
    user: { userId: 'op-1', fuelStationId: 'st-1', role: UserRole.STATION_ADMIN },
    body: { items },
    ip: '127.0.0.1',
    get: () => 'node-test',
  };
  const res: any = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(body: any) {
      jsonBody = body;
      return this;
    },
  };

  await reportHistoricalDiscrepancies(req, res);
  assert.equal(statusCode, 400);
  assert.equal(jsonBody.code, 'INVALID_BATCH_ENVELOPE');
});

test('Step B: independent batch processing produces CREATED, ALREADY_REPORTED, CONFLICT, and INVALID outcomes without mutating quota', async () => {
  const historyRows: any[] = [];
  const auditRows: any[] = [];
  const store = new Map<string, { id: string; fuelStationId: string; status: DiscrepancyStatus }>([
    ['tx-existing-same', { id: 'disc-same', fuelStationId: 'st-1', status: DiscrepancyStatus.REPORTED }],
    ['tx-existing-other', { id: 'disc-other', fuelStationId: 'st-2', status: DiscrepancyStatus.REPORTED }],
  ]);

  const mockDb: any = {
    $transaction: async (fn: (tx: any) => Promise<any>) => {
      const tx = createQuotaGuardedTx({
        offlineDiscrepancy: {
          findUnique: async ({ where }: any) => store.get(where.clientTxId) || null,
          create: async ({ data }: any) => {
            const rec = { id: `disc-${data.clientTxId}`, fuelStationId: data.fuelStationId, status: data.status };
            store.set(data.clientTxId, rec);
            return rec;
          },
        },
        farmer: {
          findFirst: async () => ({
            id: 'farmer-1',
            subCityId: 'sc-1',
            subCity: { id: 'sc-1', name: 'Bole' },
            kebele: null,
          }),
        },
        fuelType: {
          findFirst: async () => ({ id: 'ft-diesel' }),
        },
        stationSubCityAssignment: {
          findUnique: async () => ({ status: 'ACTIVE' }),
        },
        offlineDiscrepancyHistory: {
          create: async ({ data }: any) => {
            historyRows.push(data);
            return data;
          },
        },
        auditLog: {
          create: async ({ data }: any) => {
            auditRows.push(data);
            return data;
          },
        },
      });
      return fn(tx);
    },
  };

  const validOutcome = await reportHistoricalDiscrepancyItem({
    rawItem: {
      clientTxId: 'tx-new-1',
      farmerCode: 'FRM-100',
      farmerName: 'Kebede',
      fuelType: 'Diesel',
      quantityLiters: 25,
      localCreatedAt: '2026-01-10T10:00:00.000Z',
    },
    stationId: 'st-1',
    operatorId: 'op-1',
    db: mockDb,
  });
  assert.equal(validOutcome.outcome, 'CREATED');
  assert.equal(validOutcome.status, DiscrepancyStatus.REPORTED);
  assert.equal(historyRows.length, 1);
  assert.equal(auditRows.length, 1);

  const sameOutcome = await reportHistoricalDiscrepancyItem({
    rawItem: {
      clientTxId: 'tx-existing-same',
      farmerCode: 'FRM-100',
      farmerName: 'Kebede',
      fuelType: 'Diesel',
      quantityLiters: 25,
    },
    stationId: 'st-1',
    operatorId: 'op-1',
    db: mockDb,
  });
  assert.equal(sameOutcome.outcome, 'ALREADY_REPORTED');
  assert.equal(sameOutcome.discrepancyId, 'disc-same');

  const conflictOutcome = await reportHistoricalDiscrepancyItem({
    rawItem: {
      clientTxId: 'tx-existing-other',
      farmerCode: 'FRM-100',
      farmerName: 'Kebede',
      fuelType: 'Diesel',
      quantityLiters: 25,
    },
    stationId: 'st-1',
    operatorId: 'op-1',
    db: mockDb,
  });
  assert.equal(conflictOutcome.outcome, 'CONFLICT');
  assert.equal(conflictOutcome.statusCode, 409);

  const invalidOutcome = await reportHistoricalDiscrepancyItem({
    rawItem: {
      clientTxId: 'tx-bad',
      farmerCode: '',
      fuelType: 'Diesel',
      quantityLiters: -5,
    },
    stationId: 'st-1',
    operatorId: 'op-1',
    db: mockDb,
  });
  assert.equal(invalidOutcome.outcome, 'INVALID');
});

test('Step B: race-safe P2002 handling returns ALREADY_REPORTED for same station and 409 CONFLICT for cross-station', async () => {
  const makeRaceDb = (winningStationId: string): any => {
    let findCount = 0;
    return {
      $transaction: async (fn: (tx: any) => Promise<any>) => {
        const tx = createQuotaGuardedTx({
          offlineDiscrepancy: {
            findUnique: async () => {
              findCount += 1;
              if (findCount === 1) return null; // First read loses race
              return { id: 'disc-race', fuelStationId: winningStationId, status: DiscrepancyStatus.REPORTED };
            },
            create: async () => {
              const err: any = new Error('Unique constraint failed');
              err.code = 'P2002';
              throw err;
            },
          },
          farmer: { findFirst: async () => null },
          fuelType: { findFirst: async () => null },
        });
        return fn(tx);
      },
      offlineDiscrepancy: {
        findUnique: async () => ({
          id: 'disc-race',
          fuelStationId: winningStationId,
          status: DiscrepancyStatus.REPORTED,
        }),
      },
    };
  };

  const sameRace = await reportHistoricalDiscrepancyItem({
    rawItem: {
      clientTxId: 'tx-race-1',
      farmerCode: 'FRM-1',
      farmerName: 'Farmer One',
      fuelType: 'Benzene',
      quantityLiters: 15,
    },
    stationId: 'st-1',
    operatorId: 'op-1',
    db: makeRaceDb('st-1'),
  });
  assert.equal(sameRace.outcome, 'ALREADY_REPORTED');
  assert.equal(sameRace.discrepancyId, 'disc-race');

  const crossRace = await reportHistoricalDiscrepancyItem({
    rawItem: {
      clientTxId: 'tx-race-2',
      farmerCode: 'FRM-1',
      farmerName: 'Farmer One',
      fuelType: 'Benzene',
      quantityLiters: 15,
    },
    stationId: 'st-1',
    operatorId: 'op-1',
    db: makeRaceDb('st-other'),
  });
  assert.equal(crossRace.outcome, 'CONFLICT');
  assert.equal(crossRace.statusCode, 409);
});

test('Step B: reviewDiscrepancy enforces self-review 403, invalid transition 400, concurrent 409, and atomic history+AuditLog', async () => {
  // 1. Self-review forbidden (403)
  const selfDb: any = {
    $transaction: async (fn: (tx: any) => Promise<any>) =>
      fn(
        createQuotaGuardedTx({
          $queryRaw: async () => [
            { id: 'd1', status: DiscrepancyStatus.REPORTED, reportedById: 'user-1', clientTxId: 'tx-1' },
          ],
        })
      ),
  };
  await assert.rejects(
    () =>
      reviewDiscrepancy({
        id: 'd1',
        userId: 'user-1',
        rawBody: { status: DiscrepancyStatus.UNDER_INVESTIGATION, reviewNotes: 'Checking' },
        db: selfDb,
      }),
    (err: any) => err instanceof ReconciliationError && err.statusCode === 403 && err.code === 'SELF_REVIEW_FORBIDDEN'
  );

  // 2. Invalid transition (400): REPORTED -> RESOLVED directly is forbidden
  const invalidTransDb: any = {
    $transaction: async (fn: (tx: any) => Promise<any>) =>
      fn(
        createQuotaGuardedTx({
          $queryRaw: async () => [
            { id: 'd1', status: DiscrepancyStatus.REPORTED, reportedById: 'op-1', clientTxId: 'tx-1' },
          ],
        })
      ),
  };
  await assert.rejects(
    () =>
      reviewDiscrepancy({
        id: 'd1',
        userId: 'trade-1',
        rawBody: { status: DiscrepancyStatus.RESOLVED, reviewNotes: 'Skip steps' },
        db: invalidTransDb,
      }),
    (err: any) =>
      err instanceof ReconciliationError && err.statusCode === 400 && err.code === 'INVALID_DISCREPANCY_TRANSITION'
  );

  // 3. Concurrent status change (updateMany count === 0 -> 409)
  const concurrentDb: any = {
    $transaction: async (fn: (tx: any) => Promise<any>) =>
      fn(
        createQuotaGuardedTx({
          $queryRaw: async () => [
            { id: 'd1', status: DiscrepancyStatus.REPORTED, reportedById: 'op-1', clientTxId: 'tx-1' },
          ],
          offlineDiscrepancy: {
            updateMany: async () => ({ count: 0 }),
          },
        })
      ),
  };
  await assert.rejects(
    () =>
      reviewDiscrepancy({
        id: 'd1',
        userId: 'trade-1',
        rawBody: { status: DiscrepancyStatus.UNDER_INVESTIGATION, reviewNotes: 'Investigating' },
        db: concurrentDb,
      }),
    (err: any) =>
      err instanceof ReconciliationError && err.statusCode === 409 && err.code === 'CONCURRENT_STATUS_CHANGE'
  );

  // 4. Valid transition atomically writes history + AuditLog
  const historyWrites: any[] = [];
  const auditWrites: any[] = [];
  const validDb: any = {
    $transaction: async (fn: (tx: any) => Promise<any>) =>
      fn(
        createQuotaGuardedTx({
          $queryRaw: async () => [
            { id: 'd1', status: DiscrepancyStatus.REPORTED, reportedById: 'op-1', clientTxId: 'tx-1' },
          ],
          offlineDiscrepancy: {
            updateMany: async () => ({ count: 1 }),
            findUnique: async () => ({ id: 'd1', status: DiscrepancyStatus.UNDER_INVESTIGATION }),
          },
          offlineDiscrepancyHistory: {
            create: async ({ data }: any) => {
              historyWrites.push(data);
              return data;
            },
          },
          auditLog: {
            create: async ({ data }: any) => {
              auditWrites.push(data);
              return data;
            },
          },
        })
      ),
  };
  const ok = await reviewDiscrepancy({
    id: 'd1',
    userId: 'trade-1',
    rawBody: { status: DiscrepancyStatus.UNDER_INVESTIGATION, reviewNotes: 'Started review', evidenceRef: 'LOG-99' },
    db: validDb,
  });
  assert.equal(ok.success, true);
  assert.equal(ok.discrepancy?.status, DiscrepancyStatus.UNDER_INVESTIGATION);
  assert.equal(historyWrites.length, 1);
  assert.equal(historyWrites[0].fromStatus, DiscrepancyStatus.REPORTED);
  assert.equal(historyWrites[0].toStatus, DiscrepancyStatus.UNDER_INVESTIGATION);
  assert.equal(auditWrites.length, 1);
  assert.equal(auditWrites[0].action, 'OFFLINE_DISCREPANCY_REVIEWED');
});

test('Step B: recordAgricultureFindings preserves status and writes atomic history + AuditLog', async () => {
  const historyWrites: any[] = [];
  const auditWrites: any[] = [];
  let updatedData: any = null;

  const agDb: any = {
    $transaction: async (fn: (tx: any) => Promise<any>) =>
      fn(
        createQuotaGuardedTx({
          offlineDiscrepancy: {
            findUnique: async () => ({
              id: 'd1',
              status: DiscrepancyStatus.UNDER_INVESTIGATION,
              clientTxId: 'tx-1',
            }),
            update: async ({ data }: any) => {
              updatedData = data;
              return { id: 'd1', status: DiscrepancyStatus.UNDER_INVESTIGATION, ...data };
            },
          },
          offlineDiscrepancyHistory: {
            create: async ({ data }: any) => {
              historyWrites.push(data);
              return data;
            },
          },
          auditLog: {
            create: async ({ data }: any) => {
              auditWrites.push(data);
              return data;
            },
          },
        })
      ),
  };

  const res = await recordAgricultureFindings({
    id: 'd1',
    userId: 'ag-1',
    rawBody: { agricultureNotes: 'Farmer had active allocation at that time.', evidenceRef: 'AG-22' },
    db: agDb,
  });

  assert.equal(res.success, true);
  assert.equal(updatedData.status, undefined);
  assert.equal(historyWrites.length, 1);
  assert.equal(historyWrites[0].action, 'AGRICULTURE_FINDINGS');
  assert.equal(historyWrites[0].fromStatus, DiscrepancyStatus.UNDER_INVESTIGATION);
  assert.equal(historyWrites[0].toStatus, DiscrepancyStatus.UNDER_INVESTIGATION);
  assert.equal(auditWrites.length, 1);
  assert.equal(auditWrites[0].action, 'OFFLINE_DISCREPANCY_AG_FINDINGS');
});

test('Step B: listDiscrepancies and getDiscrepancyDetail enforce STATION_ADMIN isolation', async () => {
  let capturedWhere: any = null;
  const mockDb: any = {
    offlineDiscrepancy: {
      count: async ({ where }: any) => {
        capturedWhere = where;
        return 0;
      },
      findMany: async () => [],
      findUnique: async () => ({
        id: 'd-other',
        fuelStationId: 'station-B',
        history: [],
      }),
    },
    auditLog: {
      findMany: async () => [],
    },
  };

  await listDiscrepancies({
    role: UserRole.STATION_ADMIN,
    userStationId: 'station-A',
    stationId: 'station-B', // Client-supplied filter must be ignored for STATION_ADMIN
    db: mockDb,
  });
  assert.equal(capturedWhere.fuelStationId, 'station-A');

  await assert.rejects(
    () =>
      getDiscrepancyDetail({
        id: 'd-other',
        role: UserRole.STATION_ADMIN,
        userStationId: 'station-A',
        db: mockDb,
      }),
    (err: any) => err instanceof ReconciliationError && err.statusCode === 403 && err.code === 'CROSS_STATION_FORBIDDEN'
  );
});
