import test from 'node:test';
import assert from 'node:assert/strict';
import { EligibilityStatus } from '@prisma/client';
import {
  classifyFarmerDistributionStatus,
  fetchFarmersList,
} from '../src/controllers/farmer.controller.js';
import { handleGetDeveloperOptions } from '../src/controllers/system.controller.js';
import { processOfflineSyncItem } from '../src/controllers/transaction.controller.js';
import { canAttemptPhysicalDispense } from '../../client/src/utils/offlineDispenseGuard.js';
import { getReceiptStatusPresentation } from '../../client/src/utils/receiptPresentation.js';

test('Task 2: classifyFarmerDistributionStatus separates allocation-only, authorized, exhausted, suspended, and ineligible', () => {
  // Allocation-only (no FuelAuthorization and no COMPLETED tx) -> OTHERS
  assert.equal(
    classifyFarmerDistributionStatus({
      isActive: true,
      eligibilityStatus: EligibilityStatus.ELIGIBLE,
      hasApprovedAuthorization: false,
      hasCompletedTransaction: false,
    }),
    'OTHERS'
  );

  // Authorized (ACTIVE or EXHAUSTED FuelAuthorization) -> ACTIVE_APPROVED
  assert.equal(
    classifyFarmerDistributionStatus({
      isActive: true,
      eligibilityStatus: EligibilityStatus.ELIGIBLE,
      hasApprovedAuthorization: true,
      hasCompletedTransaction: false,
    }),
    'ACTIVE_APPROVED'
  );

  // Completed transaction -> ACTIVE_APPROVED
  assert.equal(
    classifyFarmerDistributionStatus({
      isActive: true,
      eligibilityStatus: EligibilityStatus.ELIGIBLE,
      hasApprovedAuthorization: false,
      hasCompletedTransaction: true,
    }),
    'ACTIVE_APPROVED'
  );

  // Suspended -> SUSPENDED_REJECTED even if hasApprovedAuthorization
  assert.equal(
    classifyFarmerDistributionStatus({
      isActive: true,
      eligibilityStatus: EligibilityStatus.SUSPENDED,
      hasApprovedAuthorization: true,
      hasCompletedTransaction: true,
    }),
    'SUSPENDED_REJECTED'
  );

  // Ineligible -> SUSPENDED_REJECTED
  assert.equal(
    classifyFarmerDistributionStatus({
      isActive: true,
      eligibilityStatus: EligibilityStatus.INELIGIBLE,
      hasApprovedAuthorization: true,
      hasCompletedTransaction: false,
    }),
    'SUSPENDED_REJECTED'
  );

  // Inactive -> SUSPENDED_REJECTED
  assert.equal(
    classifyFarmerDistributionStatus({
      isActive: false,
      eligibilityStatus: EligibilityStatus.ELIGIBLE,
      hasApprovedAuthorization: true,
      hasCompletedTransaction: true,
    }),
    'SUSPENDED_REJECTED'
  );
});

test('Task 3: fetchFarmersList omits qrToken from card select while preserving QR search in where', async () => {
  let capturedFindArgs: any;
  const mockDb: any = {
    farmer: {
      count: async () => 1,
      findMany: async (args: any) => {
        capturedFindArgs = args;
        return [
          {
            id: 'f1',
            isActive: true,
            eligibilityStatus: EligibilityStatus.ELIGIBLE,
            cards: [{ id: 'c1', status: 'ACTIVE', cardSerialNumber: 'SN-1' }],
            allocations: [],
            authorizations: [{ id: 'a1', status: 'ACTIVE' }],
            transactions: [],
          },
        ];
      },
    },
  };

  const jsonBody = await fetchFarmersList({ search: 'QR-SECRET-123' }, mockDb);

  // Card select must NOT include qrToken
  const cardSelect = capturedFindArgs.include.cards.select;
  assert.ok(cardSelect);
  assert.equal(cardSelect.qrToken, undefined);
  assert.equal(cardSelect.cardSerialNumber, true);

  // Search filter must still include qrToken
  const serializedWhere = JSON.stringify(capturedFindArgs.where);
  assert.ok(serializedWhere.includes('qrToken'));
  assert.equal(jsonBody.data[0].cards[0].qrToken, undefined);
});

test('Task 1: canAttemptPhysicalDispense blocks offline and OFFLINE_CACHED tokens', () => {
  assert.equal(canAttemptPhysicalDispense({ isOnline: false, verificationToken: 'valid-jwt' }), false);
  assert.equal(canAttemptPhysicalDispense({ isOnline: true, verificationToken: 'OFFLINE_CACHED' }), false);
  assert.equal(canAttemptPhysicalDispense({ isOnline: true, verificationToken: null }), false);
  assert.equal(canAttemptPhysicalDispense({ isOnline: true, verificationToken: 'valid-jwt' }), true);
});

test('Task 4: getReceiptStatusPresentation marks PENDING_SYNC and FAILED as provisional/unconfirmed', () => {
  const pending = getReceiptStatusPresentation('PENDING_SYNC');
  assert.equal(pending.isConfirmed, false);
  assert.equal(pending.bannerTone, 'amber');
  assert.ok(!pending.headline.includes('DISPENSING COMPLETED SUCCESSFULLY'));
  assert.ok(!pending.documentLabel.includes('Official Fuel Coupon Dispensing Receipt'));

  const failed = getReceiptStatusPresentation('FAILED');
  assert.equal(failed.isConfirmed, false);
  assert.equal(failed.bannerTone, 'rose');

  const completed = getReceiptStatusPresentation('COMPLETED');
  assert.equal(completed.isConfirmed, true);
  assert.equal(completed.bannerTone, 'emerald');
  assert.equal(completed.headline, 'DISPENSING COMPLETED SUCCESSFULLY');
});

test('Task 5: processOfflineSyncItem skips VerificationLog creation on duplicate replay and handles invalid/failed items', async () => {
  // 1. Duplicate replay: existing transaction found -> REPLAYED without creating VerificationLog
  let vLogCreatedOnReplay = false;
  const replayDb: any = {
    $transaction: async (fn: any) =>
      fn({
        fuelTransaction: {
          findFirst: async () => ({
            id: 'tx-existing',
            fuelAuthorizationId: 'auth-1',
            quantityLiters: 20,
            fuelStationId: 'st-1',
            fuelAuthorization: { remainingLiters: 80 },
          }),
        },
        verificationLog: {
          create: async () => {
            vLogCreatedOnReplay = true;
            return { id: 'vlog-1' };
          },
        },
      }),
  };

  const replayRes = await processOfflineSyncItem({
    clientTxId: 'client-tx-1',
    authorizationId: 'auth-1',
    quantityLiters: 20,
    operatorId: 'op-1',
    stationId: 'st-1',
    db: replayDb,
  });
  assert.equal(replayRes.status, 'REPLAYED');
  assert.equal(replayRes.remainingBalance, 80);
  assert.equal(vLogCreatedOnReplay, false);

  // 2. Failed synchronization: missing card/authorization returns FAILED
  const failedDb: any = {
    $transaction: async (fn: any) =>
      fn({
        fuelTransaction: { findFirst: async () => null },
        fuelAuthorization: { findUnique: async () => null },
      }),
  };
  const failedRes = await processOfflineSyncItem({
    clientTxId: 'client-tx-2',
    authorizationId: 'auth-missing',
    quantityLiters: 10,
    operatorId: 'op-1',
    stationId: 'st-1',
    db: failedDb,
  });
  assert.equal(failedRes.status, 'FAILED');
  assert.equal(failedRes.code, 'CARD_INACTIVE');

  // 3. Invalid payload returns INVALID_SYNC_ITEM without hitting DB
  const invalidRes = await processOfflineSyncItem({
    clientTxId: '',
    authorizationId: 'auth-1',
    quantityLiters: -5,
    operatorId: 'op-1',
    stationId: 'st-1',
    db: failedDb,
  });
  assert.equal(invalidRes.status, 'FAILED');
  assert.equal(invalidRes.code, 'INVALID_SYNC_ITEM');
});

test('Task 6: handleGetDeveloperOptions does not expose raw database errors in 500 response', async () => {
  const failingDb: any = {
    $queryRaw: async () => {
      throw new Error('mysql://secret-user:secret-pass@tidb-host:4000/db connection failed');
    },
  };

  let statusCode = 200;
  let body: any;
  const res: any = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(payload: any) {
      body = payload;
    },
  };

  await handleGetDeveloperOptions(res, failingDb);
  assert.equal(statusCode, 500);
  assert.equal(body.success, false);
  assert.equal(body.message, 'Failed to retrieve developer diagnostics');
  assert.equal(body.error, undefined);
  assert.ok(!JSON.stringify(body).includes('secret-pass'));
});
