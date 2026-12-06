import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Prisma } from '@prisma/client';
import { signDispenseVerificationToken } from '../src/config/jwt.js';
import { dispenseFuelSchema } from '../src/validators/dispense.validator.js';
import {
  DispenseError,
  DispenseInput,
  dispenseFuelWithinTransaction,
} from '../src/services/dispense.service.js';
import { gregorianToEthiopian } from '../src/utils/ethiopianCalendar.js';
import { isValidDispenseQuantity } from '../src/utils/dispenseQuantity.js';

const now = new Date('2026-12-05T12:00:00.000Z');
const validFrom = new Date('2026-12-01T00:00:00.000Z');
const validTo = new Date('2026-12-31T23:59:59.999Z');
const period = gregorianToEthiopian(validFrom);

interface TestAuthorization {
  id: string;
  farmerId: string;
  fuelTypeId: string;
  status: string;
  authorizedLiters: number;
  consumedLiters: number;
  remainingLiters: number;
  validFrom: Date;
  validTo: Date;
}

interface TestAllocation {
  id: string;
  farmerId: string;
  fuelTypeId: string;
  month: number;
  year: number;
  status: string;
  allocatedLiters: number;
  usedLiters: number;
  remainingLiters: number;
}

interface TestState {
  operators: Map<string, { id: string; isActive: boolean; role: string; fuelStationId: string | null }>;
  stations: Map<string, { id: string; isActive: boolean; name: string }>;
  authorizations: Map<string, TestAuthorization>;
  farmer: {
    id: string;
    isActive: boolean;
    eligibilityStatus: string;
    subCityId: string | null;
    kebeleSubCityId: string | null;
  };
  cards: Array<{
    id: string;
    status: string;
    expiresAt: Date | null;
    qrToken: string;
    cardSerialNumber: string;
  }>;
  verificationLogs: Map<string, {
    id: string;
    fuelStationId: string;
    operatorId: string;
    farmerId: string | null;
    scannedToken: string;
    result: string;
  }>;
  fuelTypes: Map<string, { id: string; isActive: boolean; currentPricePerLiter: number }>;
  assignments: Set<string>;
  allocations: Map<string, TestAllocation>;
  transactions: Array<Record<string, unknown>>;
  auditRecords: number;
}

class LockManager {
  private readonly tails = new Map<string, Promise<void>>();

  async acquire(key: string): Promise<() => void> {
    let releaseGate: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      releaseGate = resolve;
    });
    const previous = this.tails.get(key) || Promise.resolve();
    const tail = previous.then(() => gate);
    this.tails.set(key, tail);
    await previous;

    return () => {
      releaseGate();
      if (this.tails.get(key) === tail) this.tails.delete(key);
    };
  }
}

function allocationKey(farmerId: string, fuelTypeId: string, month = period.month, year = period.year): string {
  return `${farmerId}:${fuelTypeId}:${month}:${year}`;
}

function makeHarness(options: {
  eligibilityStatus?: string;
  cardStatuses?: string[];
  assignmentStations?: string[];
  monthlyRemaining?: number;
  authorizationRemaining?: number;
  fuelTypeActive?: boolean;
  cardExpiresAt?: Date | null;
} = {}) {
  const state: TestState = {
    operators: new Map([
      ['rep-1', { id: 'rep-1', isActive: true, role: 'STATION_ADMIN', fuelStationId: 'station-1' }],
    ]),
    stations: new Map([
      ['station-1', { id: 'station-1', isActive: true, name: 'Test station' }],
    ]),
    authorizations: new Map([
      ['auth-1', {
        id: 'auth-1',
        farmerId: 'farmer-1',
        fuelTypeId: 'diesel',
        status: 'ACTIVE',
        authorizedLiters: 100,
        consumedLiters: 0,
        remainingLiters: options.authorizationRemaining ?? 80,
        validFrom,
        validTo,
      }],
    ]),
    farmer: {
      id: 'farmer-1',
      isActive: true,
      eligibilityStatus: options.eligibilityStatus ?? 'ELIGIBLE',
      subCityId: 'subcity-1',
      kebeleSubCityId: null,
    },
    cards: (options.cardStatuses ?? ['ACTIVE']).map((status, index) => ({
      id: `card-${index + 1}`,
      status,
      expiresAt: options.cardExpiresAt ?? null,
      qrToken: `qr-card-${index + 1}`,
      cardSerialNumber: `serial-card-${index + 1}`,
    })),
    verificationLogs: new Map([
      ['verify-1', {
        id: 'verify-1',
        fuelStationId: 'station-1',
        operatorId: 'rep-1',
        farmerId: 'farmer-1',
        scannedToken: 'qr-card-1',
        result: 'SUCCESS',
      }],
    ]),
    fuelTypes: new Map([
      ['diesel', { id: 'diesel', isActive: options.fuelTypeActive ?? true, currentPricePerLiter: 100 }],
    ]),
    assignments: new Set(
      (options.assignmentStations ?? ['station-1']).map((stationId) => `subcity-1:${stationId}`)
    ),
    allocations: new Map([
      [allocationKey('farmer-1', 'diesel'), {
        id: 'allocation-1',
        farmerId: 'farmer-1',
        fuelTypeId: 'diesel',
        month: period.month,
        year: period.year,
        status: 'ACTIVE',
        allocatedLiters: 100,
        usedLiters: 0,
        remainingLiters: options.monthlyRemaining ?? 100,
      }],
    ]),
    transactions: [],
    auditRecords: 0,
  };
  const locks = new LockManager();
  let nextTransactionId = 1;
  const verificationToken = makeVerificationToken();

  const run = async (input: Partial<DispenseInput> = {}, operationTime = now) => {
    const completeInput: DispenseInput = {
      authorizationId: 'auth-1',
      quantityLiters: 30,
      verificationToken,
      operatorId: 'rep-1',
      stationId: 'station-1',
      ...input,
    };
    const releases: Array<() => void> = [];

    const fakeTransaction = {
      $queryRaw: async (strings: TemplateStringsArray, ...values: unknown[]): Promise<unknown[]> => {
        const sql = strings.join(' ');
        const lock = async (key: string) => {
          if (sql.includes('FOR UPDATE')) releases.push(await locks.acquire(key));
        };

        if (sql.includes('FROM fuel_stations')) {
          const stationId = String(values[0]);
          await lock(`station:${stationId}`);
          const station = state.stations.get(stationId);
          return station ? [{ ...station }] : [];
        }

        if (sql.includes('FROM users')) {
          const operatorId = String(values[0]);
          await lock(`operator:${operatorId}`);
          const operator = state.operators.get(operatorId);
          return operator ? [{ ...operator }] : [];
        }

        if (sql.includes('FROM verification_logs')) {
          const verificationLogId = String(values[0]);
          await lock(`verification:${verificationLogId}`);
          const verificationLog = state.verificationLogs.get(verificationLogId);
          return verificationLog ? [{ ...verificationLog }] : [];
        }

        if (sql.includes('FROM fuel_authorizations')) {
          const authorization = state.authorizations.get(String(values[0]));
          if (authorization && sql.includes('FOR UPDATE')) {
            await lock(`authorization:${authorization.id}`);
          }
          return authorization ? [{ ...authorization }] : [];
        }

        if (sql.includes('FROM monthly_allocations')) {
          const key = allocationKey(
            String(values[0]),
            String(values[1]),
            Number(values[2]),
            Number(values[3])
          );
          await lock(`allocation:${key}`);
          const allocation = state.allocations.get(key);
          return allocation ? [{ ...allocation }] : [];
        }

        if (sql.includes('FROM farmer_cards')) {
          const cardId = String(values[0]);
          const farmerId = String(values[1]);
          await lock(`card:${cardId}`);
          return state.cards
            .filter((card) => card.id === cardId && state.farmer.id === farmerId)
            .map((card) => ({ ...card }));
        }

        if (sql.includes('FROM farmers')) {
          const farmerId = String(values[0]);
          await lock(`farmer:${farmerId}`);
          return state.farmer.id === farmerId ? [{ ...state.farmer }] : [];
        }

        if (sql.includes('FROM fuel_types')) {
          const fuelType = state.fuelTypes.get(String(values[0]));
          if (fuelType) await lock(`fuel-type:${fuelType.id}`);
          return fuelType ? [{ ...fuelType }] : [];
        }

        if (sql.includes('FROM station_sub_city_assignments')) {
          const assignmentKey = `${String(values[0])}:${String(values[1])}`;
          await lock(`assignment:${assignmentKey}`);
          return state.assignments.has(assignmentKey) ? [{ id: 'assignment-1' }] : [];
        }

        if (sql.includes('FROM fuel_transactions')) {
          const operatorId = String(values[0]);
          const marker = String(values[1]);
          return state.transactions
            .filter((transaction) =>
              transaction.operatorId === operatorId &&
              String(transaction.notes).includes(marker)
            )
            .slice(0, 2)
            .map((transaction) => ({ ...transaction }));
        }

        throw new Error(`Unexpected fake SELECT: ${sql}`);
      },
      $executeRaw: async (strings: TemplateStringsArray, ...values: unknown[]): Promise<number> => {
        const sql = strings.join(' ');
        const quantity = Number(values[0]);
        const statusAssignment = sql.indexOf('SET status =');
        const balanceAssignment = sql.indexOf('remainingLiters = remainingLiters -');
        assert.ok(statusAssignment >= 0 && statusAssignment < balanceAssignment);
        assert.match(sql, /CASE WHEN remainingLiters =/);

        if (sql.includes('UPDATE fuel_authorizations')) {
          const authorization = state.authorizations.get(String(values[3]));
          if (!authorization || authorization.status !== 'ACTIVE' || authorization.remainingLiters < quantity) return 0;
          if (authorization.remainingLiters === quantity) authorization.status = 'EXHAUSTED';
          authorization.remainingLiters -= quantity;
          authorization.consumedLiters += quantity;
          return 1;
        }

        if (sql.includes('UPDATE monthly_allocations')) {
          const allocation = [...state.allocations.values()].find((item) => item.id === String(values[3]));
          if (!allocation || allocation.status !== 'ACTIVE' || allocation.remainingLiters < quantity) return 0;
          if (allocation.remainingLiters === quantity) allocation.status = 'EXHAUSTED';
          allocation.remainingLiters -= quantity;
          allocation.usedLiters += quantity;
          return 1;
        }

        throw new Error(`Unexpected fake UPDATE: ${sql}`);
      },
      fuelTransaction: {
        create: async ({ data }: { data: Record<string, unknown> }) => {
          const transaction = {
            ...data,
            id: `transaction-${nextTransactionId++}`,
          };
          state.transactions.push(transaction);
          return transaction;
        },
      },
      auditLog: {
        create: async () => {
          state.auditRecords += 1;
          return { id: `audit-${state.auditRecords}` };
        },
      },
    };

    try {
      return await dispenseFuelWithinTransaction(
        fakeTransaction as unknown as Prisma.TransactionClient,
        completeInput,
        operationTime
      );
    } finally {
      releases.reverse().forEach((release) => release());
    }
  };

  return { state, run, verificationToken };
}

function makeVerificationToken(
  overrides: Partial<{
    jti: string;
    verificationLogId: string;
    cardId: string;
    farmerId: string;
    authorizationId: string;
    fuelTypeId: string;
    stationId: string;
    operatorId: string;
    validFrom: string;
    validTo: string;
  }> = {},
  issuedAt = Math.floor(now.getTime() / 1000)
): string {
  return signDispenseVerificationToken({
    purpose: 'fuel-dispense',
    jti: 'challenge-1',
    verificationLogId: 'verify-1',
    cardId: 'card-1',
    farmerId: 'farmer-1',
    authorizationId: 'auth-1',
    fuelTypeId: 'diesel',
    stationId: 'station-1',
    operatorId: 'rep-1',
    validFrom: validFrom.toISOString(),
    validTo: validTo.toISOString(),
    ...overrides,
  }, issuedAt);
}

async function assertDispenseError(promise: Promise<unknown>, code: string): Promise<void> {
  await assert.rejects(promise, (error: unknown) =>
    error instanceof DispenseError && error.code === code
  );
}

test('ACTIVE card and ELIGIBLE farmer can dispense when authorized', async () => {
  const harness = makeHarness();
  const result = await harness.run();

  assert.equal(result.kind, 'created');
  assert.equal(harness.state.allocations.get(allocationKey('farmer-1', 'diesel'))?.remainingLiters, 70);
  assert.equal(harness.state.authorizations.get('auth-1')?.remainingLiters, 50);
  assert.equal(harness.state.transactions.length, 1);
  assert.equal(harness.state.auditRecords, 1);
});

test('a LOST card is rejected', async () => {
  const harness = makeHarness({ cardStatuses: ['LOST'] });
  await assertDispenseError(harness.run(), 'CARD_INACTIVE');
  assert.equal(harness.state.transactions.length, 0);
});

test('non-eligible farmer statuses are rejected', async (t) => {
  for (const eligibilityStatus of ['SUSPENDED', 'UNDER_REVIEW', 'INELIGIBLE']) {
    await t.test(eligibilityStatus, async () => {
      const harness = makeHarness({ eligibilityStatus });
      await assertDispenseError(harness.run(), 'FARMER_NOT_ELIGIBLE');
      assert.equal(harness.state.transactions.length, 0);
    });
  }
});

test('a station not assigned to the farmer Sub-City is rejected', async () => {
  const harness = makeHarness({ assignmentStations: [] });
  await assertDispenseError(harness.run(), 'STATION_NOT_ALLOCATED');
  assert.equal(harness.state.transactions.length, 0);
});

test('a station assigned to the farmer Sub-City is allowed', async () => {
  const harness = makeHarness({ assignmentStations: ['station-1'] });
  const result = await harness.run();
  assert.equal(result.kind, 'created');
});

test('a station removed from the Sub-City is immediately rejected for dispensing', async () => {
  const harness = makeHarness({ assignmentStations: ['station-1'] });
  harness.state.assignments.delete('subcity-1:station-1');
  await assertDispenseError(harness.run(), 'STATION_NOT_ALLOCATED');
  assert.equal(harness.state.transactions.length, 0);
});

test('a farmer Sub-City mismatch is rejected before station assignment is checked', async () => {
  const harness = makeHarness();
  harness.state.farmer.kebeleSubCityId = 'subcity-2';
  await assertDispenseError(harness.run(), 'FARMER_SUBCITY_MISMATCH');
  assert.equal(harness.state.transactions.length, 0);
});

test('insufficient monthly quota is rejected without creating a transaction', async () => {
  const harness = makeHarness({ monthlyRemaining: 20 });
  await assertDispenseError(harness.run(), 'MONTHLY_ALLOCATION_EXCEEDED');
  assert.equal(harness.state.transactions.length, 0);
});

test('insufficient authorization balance is rejected', async () => {
  const harness = makeHarness({ authorizationRemaining: 20 });
  await assertDispenseError(harness.run(), 'QUOTA_EXCEEDED');
  assert.equal(harness.state.transactions.length, 0);
});

test('an inactive or missing fuel type is rejected', async () => {
  const inactive = makeHarness({ fuelTypeActive: false });
  await assertDispenseError(inactive.run(), 'FUEL_TYPE_NOT_AUTHORIZED');

  const missing = makeHarness();
  missing.state.fuelTypes.delete('diesel');
  await assertDispenseError(missing.run(), 'FUEL_TYPE_NOT_AUTHORIZED');
});

test('a duplicate verification challenge returns the original transaction without a second dispense', async () => {
  const harness = makeHarness({ authorizationRemaining: 30, monthlyRemaining: 30 });
  const first = await harness.run({ quantityLiters: 30 });
  const retry = await harness.run({ quantityLiters: 30 });

  assert.equal(first.kind, 'created');
  assert.equal(retry.kind, 'replayed');
  assert.equal(harness.state.transactions.length, 1);
  assert.equal(harness.state.allocations.get(allocationKey('farmer-1', 'diesel'))?.usedLiters, 30);
});

test('reusing a verification challenge for a different quantity is rejected', async () => {
  const harness = makeHarness();
  await harness.run({ quantityLiters: 10 });
  await assertDispenseError(harness.run({ quantityLiters: 20 }), 'IDEMPOTENCY_KEY_REUSED');
  assert.equal(harness.state.transactions.length, 1);
});

test('notes are excluded from the retry fingerprint', async () => {
  const harness = makeHarness();
  await harness.run({ quantityLiters: 10, notes: 'Original note' });
  const retry = await harness.run({ quantityLiters: 10, notes: 'Changed note' });
  assert.equal(retry.kind, 'replayed');
  assert.equal(harness.state.transactions.length, 1);
});

test('reserved idempotency markers cannot be supplied in notes', async () => {
  const harness = makeHarness();
  const notes = `[DISPENSE:${'a'.repeat(64)}]`;
  assert.equal(dispenseFuelSchema.safeParse({
    authorizationId: 'auth-1',
    quantityLiters: 10,
    verificationToken: harness.verificationToken,
    notes,
  }).success, false);
  await assertDispenseError(harness.run({ notes }), 'INVALID_NOTES');
  assert.equal(harness.state.transactions.length, 0);
});

test('reusing a verification challenge with another authorization is rejected', async () => {
  const harness = makeHarness();
  harness.state.authorizations.set('auth-2', {
    id: 'auth-2',
    farmerId: 'farmer-1',
    fuelTypeId: 'diesel',
    status: 'ACTIVE',
    authorizedLiters: 40,
    consumedLiters: 0,
    remainingLiters: 40,
    validFrom,
    validTo,
  });
  await harness.run({ quantityLiters: 10 });
  await assertDispenseError(harness.run({ authorizationId: 'auth-2' }), 'CARD_VERIFICATION_MISMATCH');
  assert.equal(harness.state.transactions.length, 1);
});

test('an expired verification challenge cannot start a dispense', async () => {
  const harness = makeHarness();
  const expiredToken = makeVerificationToken({}, Math.floor(now.getTime() / 1000) - 300);
  await assertDispenseError(
    harness.run({ verificationToken: expiredToken }),
    'CARD_VERIFICATION_EXPIRED'
  );
  assert.equal(harness.state.transactions.length, 0);
});

test('a retry recovers a committed dispense after its challenge expires', async () => {
  const harness = makeHarness({ authorizationRemaining: 30, monthlyRemaining: 30 });
  const first = await harness.run({ quantityLiters: 30 });
  const retry = await harness.run({ quantityLiters: 30 }, new Date(now.getTime() + 180_000));
  assert.equal(first.kind, 'created');
  assert.equal(retry.kind, 'replayed');
  assert.equal(harness.state.transactions.length, 1);
});

test('a tampered verification challenge is rejected', async () => {
  const harness = makeHarness();
  await assertDispenseError(
    harness.run({ verificationToken: `${harness.verificationToken}x` }),
    'CARD_VERIFICATION_INVALID'
  );
  assert.equal(harness.state.transactions.length, 0);
});

test('the card logged during verification must match the signed challenge', async () => {
  const harness = makeHarness();
  const verificationLog = harness.state.verificationLogs.get('verify-1');
  assert.ok(verificationLog);
  verificationLog.scannedToken = 'another-card-token';
  await assertDispenseError(harness.run(), 'CARD_VERIFICATION_MISMATCH');
  assert.equal(harness.state.transactions.length, 0);
});

test('the presented card serial number is accepted for dispensing', async () => {
  const harness = makeHarness();
  const verificationLog = harness.state.verificationLogs.get('verify-1');
  assert.ok(verificationLog);
  verificationLog.scannedToken = 'serial-card-1';
  const result = await harness.run();
  assert.equal(result.kind, 'created');
});

test('an expired farmer card is rejected', async () => {
  const harness = makeHarness({ cardExpiresAt: new Date(now.getTime() - 1) });
  await assertDispenseError(harness.run(), 'CARD_EXPIRED');
  assert.equal(harness.state.transactions.length, 0);
});

test('concurrent retries with one verification challenge create only one transaction', async () => {
  const harness = makeHarness();
  const results = await Promise.all([harness.run(), harness.run()]);

  assert.equal(results.filter((result) => result.kind === 'created').length, 1);
  assert.equal(results.filter((result) => result.kind === 'replayed').length, 1);
  assert.equal(harness.state.transactions.length, 1);
  assert.equal(harness.state.allocations.get(allocationKey('farmer-1', 'diesel'))?.usedLiters, 30);
});

test('concurrent stations cannot exceed the shared monthly allocation', async () => {
  const harness = makeHarness({ monthlyRemaining: 50, authorizationRemaining: 40 });
  harness.state.stations.set('station-2', { id: 'station-2', isActive: true, name: 'Second test station' });
  harness.state.operators.set('rep-2', {
    id: 'rep-2',
    isActive: true,
    role: 'STATION_ADMIN',
    fuelStationId: 'station-2',
  });
  harness.state.assignments.add('subcity-1:station-2');
  harness.state.verificationLogs.set('verify-2', {
    id: 'verify-2',
    fuelStationId: 'station-2',
    operatorId: 'rep-2',
    farmerId: 'farmer-1',
    scannedToken: 'qr-card-1',
    result: 'SUCCESS',
  });
  harness.state.authorizations.set('auth-2', {
    id: 'auth-2',
    farmerId: 'farmer-1',
    fuelTypeId: 'diesel',
    status: 'ACTIVE',
    authorizedLiters: 40,
    consumedLiters: 0,
    remainingLiters: 40,
    validFrom,
    validTo,
  });

  const stationTwoToken = makeVerificationToken({
    jti: 'challenge-2',
    verificationLogId: 'verify-2',
    authorizationId: 'auth-2',
    stationId: 'station-2',
    operatorId: 'rep-2',
  });
  const attempts = await Promise.allSettled([
    harness.run({ authorizationId: 'auth-1', quantityLiters: 30 }),
    harness.run({
      authorizationId: 'auth-2',
      quantityLiters: 30,
      verificationToken: stationTwoToken,
      operatorId: 'rep-2',
      stationId: 'station-2',
    }),
  ]);
  const successful = attempts.filter((attempt) => attempt.status === 'fulfilled');
  const rejected = attempts.filter((attempt) => attempt.status === 'rejected');

  assert.equal(successful.length, 1);
  assert.equal(rejected.length, 1);
  assert.equal(harness.state.transactions.reduce((sum, tx) => sum + Number(tx.quantityLiters), 0), 30);
  assert.equal(harness.state.allocations.get(allocationKey('farmer-1', 'diesel'))?.remainingLiters, 20);
});

test('a representative cannot dispense using another station identity', async () => {
  const harness = makeHarness();
  harness.state.stations.set('station-2', { id: 'station-2', isActive: true, name: 'Second test station' });
  await assertDispenseError(harness.run({ stationId: 'station-2' }), 'CARD_VERIFICATION_MISMATCH');
  assert.equal(harness.state.transactions.length, 0);
});

test('an inactive representative is rejected', async () => {
  const harness = makeHarness();
  const representative = harness.state.operators.get('rep-1');
  assert.ok(representative);
  representative.isActive = false;
  await assertDispenseError(harness.run(), 'REPRESENTATIVE_INACTIVE');
  assert.equal(harness.state.transactions.length, 0);
});

test('a non-station user cannot dispense', async () => {
  const harness = makeHarness();
  const representative = harness.state.operators.get('rep-1');
  assert.ok(representative);
  representative.role = 'TRADE_OFFICE';
  await assertDispenseError(harness.run(), 'REPRESENTATIVE_UNAUTHORIZED');
  assert.equal(harness.state.transactions.length, 0);
});

test('two-decimal quantities are required by the service and request validator', async () => {
  for (const quantity of [0.001, 0.009, 1.234]) {
    assert.equal(isValidDispenseQuantity(quantity), false);
    assert.equal(dispenseFuelSchema.safeParse({
      authorizationId: 'auth-1',
      quantityLiters: quantity,
      verificationToken: 'token',
    }).success, false);
  }
  for (const quantity of [0.01, 1.23]) {
    assert.equal(isValidDispenseQuantity(quantity), true);
    assert.equal(dispenseFuelSchema.safeParse({
      authorizationId: 'auth-1',
      quantityLiters: quantity,
      verificationToken: 'token',
    }).success, true);
  }
});

test('zero, negative, and non-finite quantities are rejected', async () => {
  const harness = makeHarness();
  for (const quantity of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
    await assertDispenseError(harness.run({ quantityLiters: quantity }), 'INVALID_QUANTITY');
  }
});

test('quota status is exhausted only when the original balance exactly equals the dispense', async () => {
  const exact = makeHarness({ monthlyRemaining: 30, authorizationRemaining: 30 });
  await exact.run({ quantityLiters: 30 });
  assert.equal(exact.state.authorizations.get('auth-1')?.status, 'EXHAUSTED');
  assert.equal(exact.state.allocations.get(allocationKey('farmer-1', 'diesel'))?.status, 'EXHAUSTED');

  const greater = makeHarness({ monthlyRemaining: 40, authorizationRemaining: 40 });
  await greater.run({ quantityLiters: 30 });
  assert.equal(greater.state.authorizations.get('auth-1')?.status, 'ACTIVE');
  assert.equal(greater.state.allocations.get(allocationKey('farmer-1', 'diesel'))?.status, 'ACTIVE');

  const below = makeHarness({ monthlyRemaining: 20, authorizationRemaining: 20 });
  await assertDispenseError(below.run({ quantityLiters: 30 }), 'QUOTA_EXCEEDED');
  assert.equal(below.state.transactions.length, 0);
});

test('the dispense request requires a signed verification token and rejects client station identity', () => {
  const base = {
    authorizationId: 'auth-1',
    quantityLiters: 10,
    verificationToken: 'token',
  };
  assert.equal(dispenseFuelSchema.safeParse(base).success, true);
  assert.equal(dispenseFuelSchema.safeParse({ authorizationId: 'auth-1', quantityLiters: 10 }).success, false);
  assert.equal(dispenseFuelSchema.safeParse({ ...base, stationId: 'station-2' }).success, false);
});
