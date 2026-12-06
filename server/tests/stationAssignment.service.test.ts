import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Prisma } from '@prisma/client';
import {
  addSubCityStationAssignment,
  removeSubCityStationAssignment,
  replaceSubCityStationAssignments,
  StationAssignmentError,
} from '../src/services/stationAssignment.service.js';
import { requireRole } from '../src/middleware/auth.js';

const assignedAt = new Date('2026-12-01T10:00:00.000Z');

interface TestStation {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
}

interface TestAssignment {
  id: string;
  subCityId: string;
  fuelStationId: string;
  status: 'ACTIVE' | 'REVOKED' | 'TRANSFERRED';
  assignedById: string;
  assignedAt: Date;
  updatedAt: Date;
}

function makeHarness(options: {
  assignments?: Array<Pick<TestAssignment, 'fuelStationId' | 'status'>>;
  stations?: TestStation[];
} = {}) {
  const state = {
    subCity: { id: 'subcity-1', code: 'SC-1', name: 'Test Sub-City' },
    stations: new Map<string, TestStation>(
      (options.stations ?? [
        { id: 'station-1', code: 'FS-1', name: 'Station One', isActive: true },
        { id: 'station-2', code: 'FS-2', name: 'Station Two', isActive: true },
        { id: 'station-3', code: 'FS-3', name: 'Station Three', isActive: false },
      ]).map((station) => [station.id, station])
    ),
    assignments: (options.assignments ?? []).map((assignment, index) => ({
      id: `assignment-${index + 1}`,
      subCityId: 'subcity-1',
      fuelStationId: assignment.fuelStationId,
      status: assignment.status,
      assignedById: 'trade-1',
      assignedAt,
      updatedAt: assignedAt,
    })) as TestAssignment[],
    audits: [] as Array<Record<string, unknown>>,
    historicalTransactions: ['receipt-existing'],
  };
  let nextAssignmentId = state.assignments.length + 1;

  const tx = {
    $queryRaw: async (strings: TemplateStringsArray, ...values: unknown[]): Promise<unknown[]> => {
      const sql = strings.join(' ');
      if (sql.includes('FROM sub_cities')) {
        return [{ id: state.subCity.id, code: state.subCity.code, name: state.subCity.name }];
      }
      if (sql.includes('FROM station_sub_city_assignments')) {
        return state.assignments.map(({ id }) => ({ id }));
      }
      if (sql.includes('FROM fuel_stations')) {
        return values.map((id) => ({ id }));
      }
      throw new Error(`Unexpected fake SELECT: ${sql}`);
    },
    fuelStation: {
      findMany: async ({ where }: { where: { id: { in: string[] } } }) =>
        where.id.in
          .map((id) => state.stations.get(id))
          .filter((station): station is TestStation => Boolean(station))
          .map((station) => ({ ...station })),
    },
    stationSubCityAssignment: {
      findMany: async ({ where }: { where: { subCityId: string } }) =>
        state.assignments
          .filter((assignment) => assignment.subCityId === where.subCityId)
          .map((assignment) => ({ ...assignment })),
      update: async ({ where, data }: { where: { id: string }; data: Partial<TestAssignment> }) => {
        const assignment = state.assignments.find((item) => item.id === where.id);
        if (!assignment) throw new Error('Assignment not found');
        Object.assign(assignment, data, { updatedAt: new Date() });
        return { ...assignment };
      },
      create: async ({ data }: { data: Omit<TestAssignment, 'id' | 'assignedAt' | 'updatedAt'> }) => {
        const assignment: TestAssignment = {
          ...data,
          id: `assignment-${nextAssignmentId++}`,
          assignedAt: new Date(),
          updatedAt: new Date(),
        };
        state.assignments.push(assignment);
        return { ...assignment };
      },
    },
    auditLog: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        state.audits.push(data);
        return { id: `audit-${state.audits.length}` };
      },
    },
  };

  return { state, tx: tx as unknown as Prisma.TransactionClient };
}

async function assertAssignmentError(promise: Promise<unknown>, code: string): Promise<void> {
  await assert.rejects(promise, (error: unknown) =>
    error instanceof StationAssignmentError && error.code === code
  );
}

test('one Sub-City can be assigned multiple stations', async () => {
  const harness = makeHarness();
  const result = await replaceSubCityStationAssignments(harness.tx, {
    subCityId: 'subcity-1',
    fuelStationIds: ['station-1', 'station-2'],
    actorId: 'trade-1',
  });

  assert.deepEqual(result.newStationList.map(({ id }) => id), ['station-1', 'station-2']);
  assert.equal(harness.state.assignments.filter(({ status }) => status === 'ACTIVE').length, 2);
  assert.equal(harness.state.audits.length, 1);
});

test('adding a station retains the existing assignments', async () => {
  const harness = makeHarness({ assignments: [{ fuelStationId: 'station-1', status: 'ACTIVE' }] });
  const result = await addSubCityStationAssignment(harness.tx, {
    subCityId: 'subcity-1',
    addFuelStationId: 'station-2',
    actorId: 'trade-1',
  });

  assert.deepEqual(result.previousStationList.map(({ id }) => id), ['station-1']);
  assert.deepEqual(result.newStationList.map(({ id }) => id), ['station-1', 'station-2']);
  assert.deepEqual(result.addedStations.map(({ id }) => id), ['station-2']);
});

test('removing one station revokes only that assignment and preserves history', async () => {
  const harness = makeHarness({
    assignments: [
      { fuelStationId: 'station-1', status: 'ACTIVE' },
      { fuelStationId: 'station-2', status: 'ACTIVE' },
    ],
  });
  const result = await removeSubCityStationAssignment(harness.tx, {
    subCityId: 'subcity-1',
    removeFuelStationId: 'station-1',
    actorId: 'trade-1',
  });

  assert.equal(harness.state.assignments.length, 2);
  assert.equal(harness.state.assignments.find(({ fuelStationId }) => fuelStationId === 'station-1')?.status, 'REVOKED');
  assert.equal(harness.state.assignments.find(({ fuelStationId }) => fuelStationId === 'station-2')?.status, 'ACTIVE');
  assert.deepEqual(result.removedStations.map(({ id }) => id), ['station-1']);
  assert.deepEqual(harness.state.historicalTransactions, ['receipt-existing']);
});

test('duplicate station IDs are rejected without creating assignments', async () => {
  const harness = makeHarness();
  await assertAssignmentError(
    replaceSubCityStationAssignments(harness.tx, {
      subCityId: 'subcity-1',
      fuelStationIds: ['station-1', 'station-1'],
      actorId: 'trade-1',
    }),
    'DUPLICATE_STATIONS'
  );
  assert.equal(harness.state.assignments.length, 0);
});

test('inactive stations cannot be newly assigned', async () => {
  const harness = makeHarness();
  await assertAssignmentError(
    replaceSubCityStationAssignments(harness.tx, {
      subCityId: 'subcity-1',
      fuelStationIds: ['station-3'],
      actorId: 'trade-1',
    }),
    'STATION_INACTIVE'
  );
  assert.equal(harness.state.assignments.length, 0);
});

test('a repeated assignment does not create duplicates or duplicate audit records', async () => {
  const harness = makeHarness({ assignments: [{ fuelStationId: 'station-1', status: 'ACTIVE' }] });
  const result = await addSubCityStationAssignment(harness.tx, {
    subCityId: 'subcity-1',
    addFuelStationId: 'station-1',
    actorId: 'trade-1',
  });

  assert.equal(result.changed, false);
  assert.equal(harness.state.assignments.length, 1);
  assert.equal(harness.state.audits.length, 0);
});

test('assignment audits include actor, time, Sub-City, and before-and-after station lists', async () => {
  const harness = makeHarness({ assignments: [{ fuelStationId: 'station-1', status: 'ACTIVE' }] });
  await replaceSubCityStationAssignments(harness.tx, {
    subCityId: 'subcity-1',
    fuelStationIds: ['station-1', 'station-2'],
    actorId: 'trade-1',
    ipAddress: '127.0.0.1',
  });
  await replaceSubCityStationAssignments(harness.tx, {
    subCityId: 'subcity-1',
    fuelStationIds: ['station-2'],
    actorId: 'trade-1',
    ipAddress: '127.0.0.1',
  });

  const [addAudit, removeAudit] = harness.state.audits;
  const addedDetails = JSON.parse(String(addAudit.details));
  const removedDetails = JSON.parse(String(removeAudit.details));
  assert.equal(addAudit.userId, 'trade-1');
  assert.equal(addAudit.action, 'UPDATE_SUBCITY_STATION_ASSIGNMENTS');
  assert.equal(addedDetails.actorId, 'trade-1');
  assert.equal(addedDetails.subCity.id, 'subcity-1');
  assert.deepEqual(addedDetails.previousStationList.map(({ id }: { id: string }) => id), ['station-1']);
  assert.deepEqual(addedDetails.newStationList.map(({ id }: { id: string }) => id), ['station-1', 'station-2']);
  assert.deepEqual(addedDetails.addedStations.map(({ id }: { id: string }) => id), ['station-2']);
  assert.ok(addedDetails.changedAt);
  assert.deepEqual(removedDetails.removedStations.map(({ id }: { id: string }) => id), ['station-1']);
  assert.deepEqual(removedDetails.previousStationList.map(({ id }: { id: string }) => id), ['station-1', 'station-2']);
  assert.deepEqual(removedDetails.newStationList.map(({ id }: { id: string }) => id), ['station-2']);
});

test('non-Trade users are rejected by the assignment route role guard', () => {
  let responseStatus = 0;
  let responseBody: unknown;
  let nextCalled = false;
  const res = {
    status(status: number) {
      responseStatus = status;
      return this;
    },
    json(body: unknown) {
      responseBody = body;
      return this;
    },
  };
  const req = { user: { role: 'AGRICULTURE_OFFICE' } };

  requireRole('TRADE_OFFICE')(
    req as never,
    res as never,
    (() => {
      nextCalled = true;
    }) as never
  );

  assert.equal(responseStatus, 403);
  assert.equal(nextCalled, false);
  assert.match(String((responseBody as { message?: string })?.message), /TRADE_OFFICE/);
});
