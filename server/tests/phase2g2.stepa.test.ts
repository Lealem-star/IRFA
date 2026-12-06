import test from 'node:test';
import assert from 'node:assert/strict';
import { EligibilityStatus, TransactionStatus } from '@prisma/client';
import {
  buildFarmerFuelTypeBreakdown,
  fetchFarmersList,
} from '../src/controllers/farmer.controller.js';
import { sanitizeDiagnosticError } from '../src/controllers/system.controller.js';
import {
  INVALID_CLIENT_TX_ID_WARNING,
  mergeAndDeduplicatePreservedRecords,
  readPreservedFromLocalStorage,
} from '../../client/src/utils/offlineRecordReader.js';

test('Task 1: buildFarmerFuelTypeBreakdown keeps Diesel and Benzene separate', () => {
  const breakdown = buildFarmerFuelTypeBreakdown({
    allocations: [
      { fuelTypeId: 'ft-d', allocatedLiters: 120, fuelType: { id: 'ft-d', code: 'DIESEL', name: 'Diesel' } },
      { fuelTypeId: 'ft-b', allocatedLiters: 60, fuelType: { id: 'ft-b', code: 'BENZENE', name: 'Benzene' } },
    ],
    completedTransactions: [
      { fuelTypeId: 'ft-d', quantityLiters: 40, fuelType: { id: 'ft-d', code: 'DIESEL', name: 'Diesel' } },
      { fuelTypeId: 'ft-d', quantityLiters: 10, fuelType: { id: 'ft-d', code: 'DIESEL', name: 'Diesel' } },
      { fuelTypeId: 'ft-b', quantityLiters: 25, fuelType: { id: 'ft-b', code: 'BENZENE', name: 'Benzene' } },
    ],
  });

  assert.equal(breakdown.length, 2);
  const diesel = breakdown.find((b) => b.fuelTypeCode === 'DIESEL')!;
  const benzene = breakdown.find((b) => b.fuelTypeCode === 'BENZENE')!;
  assert.equal(diesel.allocatedLiters, 120);
  assert.equal(diesel.dispensedLiters, 50);
  assert.equal(diesel.remainingLiters, 70);

  assert.equal(benzene.allocatedLiters, 60);
  assert.equal(benzene.dispensedLiters, 25);
  assert.equal(benzene.remainingLiters, 35);
});

test('Task 1: fetchFarmersList preserves distributionSummary, adds byFuelType, and filters COMPLETED transactions', async () => {
  let capturedArgs: any;
  const mockDb: any = {
    farmer: {
      count: async () => 1,
      findMany: async (args: any) => {
        capturedArgs = args;
        return [
          {
            id: 'f1',
            isActive: true,
            eligibilityStatus: EligibilityStatus.ELIGIBLE,
            cards: [],
            allocations: [
              { fuelTypeId: 'ft-d', allocatedLiters: 100, fuelType: { id: 'ft-d', code: 'DIESEL', name: 'Diesel' } },
              { fuelTypeId: 'ft-b', allocatedLiters: 50, fuelType: { id: 'ft-b', code: 'BENZENE', name: 'Benzene' } },
            ],
            authorizations: [{ id: 'a1', status: 'ACTIVE' }],
            transactions: [
              { fuelTypeId: 'ft-d', quantityLiters: 30, fuelType: { id: 'ft-d', code: 'DIESEL', name: 'Diesel' } },
            ],
          },
        ];
      },
    },
  };

  const res = await fetchFarmersList({}, mockDb);
  assert.equal(capturedArgs.include.transactions.where.status, TransactionStatus.COMPLETED);

  const summary = (res.data[0] as any).distributionSummary;
  assert.equal(summary.allocatedLiters, 150);
  assert.equal(summary.dispensedLiters, 30);
  assert.equal(summary.remainingLiters, 120);
  assert.equal(summary.byFuelType.length, 2);
  assert.equal(summary.byFuelType[0].remainingLiters, 70);
  assert.equal(summary.byFuelType[1].remainingLiters, 50);
});

test('Task 2: sanitizeDiagnosticError redacts URIs and credentials', () => {
  const err = new Error('Connection failed to mysql://admin:SuperSecret123@tidb.example.com:4000/irfa?password=abc');
  const sanitized = sanitizeDiagnosticError(err);
  assert.ok(!sanitized.includes('SuperSecret123'));
  assert.ok(!sanitized.includes('tidb.example.com'));
  assert.ok(!sanitized.includes('password=abc'));
  assert.ok(sanitized.includes('[REDACTED_URI]'));
});

test('Task 3: readPreservedFromLocalStorage isolates by station and preserves records read-only', () => {
  const storeData: Record<string, string> = {
    irfa_offline_queue_st1: JSON.stringify([
      {
        clientTxId: 'tx-1',
        stationId: 'st1',
        authorizationId: 'a1',
        farmerId: 'f1',
        farmerName: 'Abebe',
        farmerCode: 'FR-001',
        fuelType: 'Diesel',
        quantityLiters: 20,
        createdAt: '2026-12-06T10:00:00Z',
      },
      {
        clientTxId: 'tx-other',
        stationId: 'st2',
        authorizationId: 'a2',
        farmerId: 'f2',
        farmerName: 'Kebede',
        farmerCode: 'FR-002',
        fuelType: 'Benzene',
        quantityLiters: 10,
        createdAt: '2026-12-06T10:05:00Z',
      },
    ]),
  };
  let setCalled = false;
  const mockStorage: any = {
    getItem: (k: string) => storeData[k] ?? null,
    setItem: () => {
      setCalled = true;
    },
  };

  const res = readPreservedFromLocalStorage('st1', mockStorage);
  assert.equal(res.storageError, null);
  assert.equal(res.records.length, 1);
  assert.equal(res.records[0].clientTxId, 'tx-1');
  assert.equal(setCalled, false);
});

test('Task 3: readPreservedFromLocalStorage handles corrupted JSON safely without deleting raw data', () => {
  const rawCorrupted = '{not-valid-json';
  const storeData: Record<string, string> = {
    irfa_offline_queue_st1: rawCorrupted,
  };
  let mutated = false;
  const mockStorage: any = {
    getItem: (k: string) => storeData[k] ?? null,
    setItem: () => {
      mutated = true;
    },
    removeItem: () => {
      mutated = true;
    },
  };

  const res = readPreservedFromLocalStorage('st1', mockStorage);
  assert.equal(res.records.length, 0);
  assert.ok(res.storageError && res.storageError.includes('corrupted'));
  assert.equal(mutated, false);
  assert.equal(storeData.irfa_offline_queue_st1, rawCorrupted);
});

test('Task 3: mergeAndDeduplicatePreservedRecords merges IndexedDB and localStorage without losing unique records', () => {
  const res = mergeAndDeduplicatePreservedRecords({
    stationId: 'st1',
    idbRecords: [
      {
        clientTxId: 'tx-idb-1',
        stationId: 'st1',
        authorizationId: 'a1',
        farmerId: 'f1',
        farmerName: 'Abebe',
        farmerCode: 'FR-001',
        fuelType: 'Diesel',
        quantityLiters: 20,
        createdAt: '2026-12-06T10:00:00Z',
      },
      {
        clientTxId: 'tx-shared',
        stationId: 'st1',
        authorizationId: 'a2',
        farmerId: 'f2',
        farmerName: 'Kebede',
        farmerCode: 'FR-002',
        fuelType: 'Diesel',
        quantityLiters: 15,
        createdAt: '2026-12-06T10:01:00Z',
      },
    ],
    lsRecords: [
      {
        clientTxId: 'tx-shared',
        stationId: 'st1',
        authorizationId: 'a2',
        farmerId: 'f2',
        farmerName: 'Kebede',
        farmerCode: 'FR-002',
        fuelType: 'Diesel',
        quantityLiters: 15,
        createdAt: '2026-12-06T10:01:00Z',
      },
      {
        clientTxId: 'tx-ls-only',
        stationId: 'st1',
        authorizationId: 'a3',
        farmerId: 'f3',
        farmerName: 'Almaz',
        farmerCode: 'FR-003',
        fuelType: 'Benzene',
        quantityLiters: 30,
        createdAt: '2026-12-06T10:02:00Z',
      },
      {
        clientTxId: 'tx-other-station',
        stationId: 'st2',
        authorizationId: 'a4',
        farmerId: 'f4',
        farmerName: 'Dawit',
        farmerCode: 'FR-004',
        fuelType: 'Diesel',
        quantityLiters: 10,
        createdAt: '2026-12-06T10:03:00Z',
      },
    ],
  });

  assert.equal(res.storageError, null);
  assert.equal(res.records.length, 3);
  assert.deepEqual(
    res.records.map((r) => r.clientTxId),
    ['tx-idb-1', 'tx-shared', 'tx-ls-only']
  );
});

test('Task 3: readPreservedFromLocalStorage deduplicates duplicate clientTxIds and flags missing/invalid clientTxId', () => {
  const storeData: Record<string, string> = {
    irfa_offline_queue_st1: JSON.stringify([
      {
        clientTxId: 'tx-dup',
        stationId: 'st1',
        authorizationId: 'a1',
        farmerId: 'f1',
        farmerName: 'Abebe',
        farmerCode: 'FR-001',
        fuelType: 'Diesel',
        quantityLiters: 20,
        createdAt: '2026-12-06T10:00:00Z',
      },
      {
        clientTxId: 'tx-dup',
        stationId: 'st1',
        authorizationId: 'a1',
        farmerId: 'f1',
        farmerName: 'Abebe',
        farmerCode: 'FR-001',
        fuelType: 'Diesel',
        quantityLiters: 20,
        createdAt: '2026-12-06T10:00:00Z',
      },
      {
        clientTxId: '   ',
        stationId: 'st1',
        authorizationId: 'a2',
        farmerId: 'f2',
        farmerName: 'Kebede',
        farmerCode: 'FR-002',
        fuelType: 'Benzene',
        quantityLiters: 10,
        createdAt: '2026-12-06T10:05:00Z',
      },
      {
        stationId: 'st1',
        authorizationId: 'a3',
        farmerId: 'f3',
        farmerName: 'Sara',
        farmerCode: 'FR-003',
        fuelType: 'Diesel',
        quantityLiters: 5,
        createdAt: '2026-12-06T10:06:00Z',
      },
    ]),
  };

  let mutated = false;
  const mockStorage: any = {
    getItem: (k: string) => storeData[k] ?? null,
    setItem: () => {
      mutated = true;
    },
    removeItem: () => {
      mutated = true;
    },
  };

  const res = readPreservedFromLocalStorage('st1', mockStorage);
  assert.equal(res.records.length, 1);
  assert.equal(res.records[0].clientTxId, 'tx-dup');
  assert.equal(res.storageError, INVALID_CLIENT_TX_ID_WARNING);
  assert.equal(mutated, false);
});
