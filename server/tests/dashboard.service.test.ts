import test from 'node:test';
import assert from 'node:assert/strict';
import { AuthStatus, ShortageStatus, UserRole, VerificationResult } from '@prisma/client';
import {
  aggregateSubCityDistribution,
  buildStationDistribution,
  calculateUtilizationPercentage,
  classifyFarmerUsage,
  computeFarmerPopulationMetrics,
  getServerTodayBounds,
  getStationDashboard,
  getSystemAdminDashboard,
  getTradeDashboard,
  LOGIN_AUDIT_ACTIONS,
  resolveReportingPeriod,
  summarizeShortageStatusCounts,
} from '../src/services/dashboard.service.js';
import { getDashboardStats } from '../src/controllers/dashboard.controller.js';
import {
  addisAbabaTodayBounds,
  ethiopianMonthBounds,
  gregorianToEthiopian,
} from '../src/utils/ethiopianCalendar.js';
import { VALID_MONTHLY_AUTH_STATUSES } from '../src/services/dashboard.service.js';

test('classifyFarmerUsage classifies NOT_USED, PARTIALLY_USED, and FULLY_USED correctly', () => {
  assert.equal(classifyFarmerUsage(100, 0), 'NOT_USED');
  assert.equal(classifyFarmerUsage(100, 45), 'PARTIALLY_USED');
  assert.equal(classifyFarmerUsage(100, 100), 'FULLY_USED');
  assert.equal(classifyFarmerUsage(100, 120), 'FULLY_USED');
  assert.equal(classifyFarmerUsage(0, 0), 'NOT_USED');
});

test('calculateUtilizationPercentage handles zero allocation and rounds to 1 decimal', () => {
  assert.equal(calculateUtilizationPercentage(0, 0), 0);
  assert.equal(calculateUtilizationPercentage(50, 0), 0);
  assert.equal(calculateUtilizationPercentage(50, 200), 25);
  assert.equal(calculateUtilizationPercentage(1, 3), 33.3);
});

test('resolveReportingPeriod defaults to current Ethiopian month and validates overrides', () => {
  const fixedNow = new Date(2025, 0, 15, 12, 0, 0); // Jan 15, 2025 -> Tir 2017 EC
  const defaultPeriod = resolveReportingPeriod(undefined, undefined, fixedNow);
  assert.equal(defaultPeriod.year, 2017);
  assert.equal(defaultPeriod.month, 5);

  const customPeriod = resolveReportingPeriod(3, 2017, fixedNow);
  assert.equal(customPeriod.month, 3);
  assert.equal(customPeriod.year, 2017);
  assert.equal(customPeriod.monthName, 'Hidar');

  const invalidMonth = resolveReportingPeriod(14, 2017, fixedNow);
  assert.equal(invalidMonth.month, defaultPeriod.month);
});

test('ethiopianMonthBounds returns exact Addis Ababa UTC instants and half-open nextStart', () => {
  // Meskerem 1, 2017 EC = 2024-09-11 00:00:00+03:00 = 2024-09-10T21:00:00.000Z
  const meskerem = ethiopianMonthBounds(2017, 1);
  assert.equal(meskerem.start.toISOString(), '2024-09-10T21:00:00.000Z');
  // Tikimt 1, 2017 EC = 2024-10-11 00:00:00+03:00 = 2024-10-10T21:00:00.000Z
  assert.equal(meskerem.nextStart.toISOString(), '2024-10-10T21:00:00.000Z');
  assert.equal(meskerem.end.toISOString(), '2024-10-10T20:59:59.999Z');

  const pagume2017 = ethiopianMonthBounds(2017, 13);
  const diffDays = Math.round(
    (pagume2017.nextStart.getTime() - pagume2017.start.getTime()) / (1000 * 60 * 60 * 24)
  );
  assert.equal(diffDays, 5); // 2017 % 4 !== 3 -> 5 days
});

test('gregorianToEthiopian uses Africa/Addis_Ababa around UTC midnight', () => {
  // 2024-09-10T20:59:59Z is 2024-09-10 23:59:59+03:00 -> Pagume 5, 2016 EC
  const beforeMidnightAddis = new Date('2024-09-10T20:59:59.000Z');
  assert.deepEqual(gregorianToEthiopian(beforeMidnightAddis), { year: 2016, month: 13, day: 5 });

  // 2024-09-10T21:00:00Z is 2024-09-11 00:00:00+03:00 -> Meskerem 1, 2017 EC
  const atMidnightAddis = new Date('2024-09-10T21:00:00.000Z');
  assert.deepEqual(gregorianToEthiopian(atMidnightAddis), { year: 2017, month: 1, day: 1 });

  // 2024-09-10T22:30:00Z is 2024-09-11 01:30:00+03:00 -> Meskerem 1, 2017 EC
  const afterUtcMidnightAddis = new Date('2024-09-10T22:30:00.000Z');
  assert.deepEqual(gregorianToEthiopian(afterUtcMidnightAddis), { year: 2017, month: 1, day: 1 });
});

test('getServerTodayBounds and addisAbabaTodayBounds use Addis Ababa midnight in UTC', () => {
  // 2026-06-10T21:30:00Z is 2026-06-11 00:30:00+03:00 in Addis Ababa
  const sample = new Date('2026-06-10T21:30:00.000Z');
  const bounds = getServerTodayBounds(sample);
  const direct = addisAbabaTodayBounds(sample);
  assert.equal(bounds.start.toISOString(), '2026-06-10T21:00:00.000Z');
  assert.equal(bounds.nextStart.toISOString(), '2026-06-11T21:00:00.000Z');
  assert.equal(direct.start.toISOString(), bounds.start.toISOString());
  assert.equal(direct.nextStart.toISOString(), bounds.nextStart.toISOString());
});

test('VALID_MONTHLY_AUTH_STATUSES includes ACTIVE and EXHAUSTED, excludes REVOKED and EXPIRED', () => {
  const allStatuses = Object.values(AuthStatus);
  assert.deepEqual(allStatuses.sort(), ['ACTIVE', 'EXHAUSTED', 'EXPIRED', 'REVOKED']);
  assert.ok(VALID_MONTHLY_AUTH_STATUSES.includes(AuthStatus.ACTIVE));
  assert.ok(VALID_MONTHLY_AUTH_STATUSES.includes(AuthStatus.EXHAUSTED));
  assert.ok(!VALID_MONTHLY_AUTH_STATUSES.includes(AuthStatus.REVOKED as any));
  assert.ok(!VALID_MONTHLY_AUTH_STATUSES.includes(AuthStatus.EXPIRED as any));
});

test('LOGIN_AUDIT_ACTIONS includes USER_LOGIN, LOGIN_SUCCESS, and LOGIN', () => {
  assert.ok(LOGIN_AUDIT_ACTIONS.includes('USER_LOGIN'));
  assert.ok(LOGIN_AUDIT_ACTIONS.includes('LOGIN_SUCCESS'));
  assert.ok(LOGIN_AUDIT_ACTIONS.includes('LOGIN'));
});

test('summarizeShortageStatusCounts aggregates counts greater than 10 accurately', () => {
  const summary = summarizeShortageStatusCounts([
    { status: ShortageStatus.REPORTED, _count: { id: 14 } },
    { status: ShortageStatus.UNDER_REVIEW, _count: { id: 6 } },
    { status: ShortageStatus.CONFIRMED, _count: { id: 7 } },
    { status: ShortageStatus.RESOLVED, _count: { id: 25 } },
    { status: ShortageStatus.REJECTED, _count: { id: 3 } },
  ]);
  assert.equal(summary.total, 55);
  assert.equal(summary.open, 14);
  assert.equal(summary.acknowledged, 13);
  assert.equal(summary.resolved, 25);
});

test('computeFarmerPopulationMetrics deduplicates farmers across fuel types and stations', () => {
  // Farmer 1 has 100L Diesel + 50L Benzene = 150L allocated, and dispensed 60L at Station A + 40L at Station B = 100L
  // Farmer 2 has 80L allocated and 80L dispensed (FULLY_USED)
  // Farmer 3 has 50L allocated and 0L dispensed (NOT_USED)
  // Duplicate Farmer 1 entry in input is ignored
  const metrics = computeFarmerPopulationMetrics({
    farmers: [
      { id: 'f1', subCityId: 'sc1' },
      { id: 'f1', subCityId: 'sc1' },
      { id: 'f2', subCityId: 'sc1' },
      { id: 'f3', subCityId: 'sc2' },
    ],
    allocatedByFarmer: new Map([
      ['f1', 150],
      ['f2', 80],
      ['f3', 50],
    ]),
    dispensedByFarmer: new Map([
      ['f1', 100],
      ['f2', 80],
    ]),
  });

  assert.equal(metrics.totalFarmers, 3);
  assert.equal(metrics.partiallyUsedFarmers, 1);
  assert.equal(metrics.fullyUsedFarmers, 1);
  assert.equal(metrics.notUsedFarmers, 1);
  assert.equal(metrics.distinctFarmersServed, 2);
  assert.equal(metrics.distinctFarmersNotServed, 1);
});

test('aggregateSubCityDistribution calculates Sub-City allocated, dispensed, and utilization', () => {
  const result = aggregateSubCityDistribution({
    subCities: [
      { id: 'sc1', code: 'SC1', name: 'SubCity One' },
      { id: 'sc2', code: 'SC2', name: 'SubCity Two' },
    ],
    farmers: [
      { id: 'f1', subCityId: 'sc1' },
      { id: 'f2', subCityId: 'sc1' },
      { id: 'f3', subCityId: 'sc2' },
    ],
    allocatedByFarmer: new Map([
      ['f1', 100],
      ['f2', 100],
      ['f3', 50],
    ]),
    dispensedByFarmer: new Map([
      ['f1', 50],
      ['f3', 25],
    ]),
    countOnlyServed: true,
  });

  assert.equal(result[0].farmersCount, 1);
  assert.equal(result[0].allocatedLiters, 200);
  assert.equal(result[0].dispensedLiters, 50);
  assert.equal(result[0].utilizationPercentage, 25);

  assert.equal(result[1].farmersCount, 1);
  assert.equal(result[1].allocatedLiters, 50);
  assert.equal(result[1].dispensedLiters, 25);
  assert.equal(result[1].utilizationPercentage, 50);
});

test('buildStationDistribution includes inactive stations only when they have historical transactions', () => {
  const stations = [
    { id: 'st1', name: 'Active Station', code: 'S1', isActive: true },
    { id: 'st2', name: 'Inactive With Tx', code: 'S2', isActive: false },
    { id: 'st3', name: 'Inactive Empty', code: 'S3', isActive: false },
  ];
  const stationTxMap = new Map([
    ['st1', { liters: 300, count: 5 }],
    ['st2', { liters: 120, count: 2 }],
  ]);
  const stationFarmersMap = new Map([
    ['st1', new Set(['f1', 'f2'])],
    ['st2', new Set(['f3'])],
  ]);

  const dist = buildStationDistribution({ stations, stationTxMap, stationFarmersMap });
  assert.equal(dist.length, 2);
  assert.equal(dist[0].isActive, true);
  assert.equal(dist[1].id, 'st2');
  assert.equal(dist[1].isActive, false);
  assert.equal(dist[1].dispensedLiters, 120);
});

test('getSystemAdminDashboard queries USER_LOGIN alongside LOGIN_SUCCESS and LOGIN', async () => {
  let capturedWhere: any;
  const mockDb: any = {
    user: {
      count: async () => 10,
      groupBy: async () => [{ role: UserRole.SYSTEM_ADMIN, _count: { id: 1 } }],
    },
    fuelStation: { count: async () => 3 },
    auditLog: {
      findMany: async (args: any) => {
        if (args?.where?.action) {
          capturedWhere = args.where;
          return [
            {
              id: 'log1',
              action: 'USER_LOGIN',
              createdAt: new Date('2026-01-01T08:00:00Z'),
              user: { fullName: 'Admin User', role: UserRole.SYSTEM_ADMIN },
            },
          ];
        }
        return [];
      },
    },
    $queryRaw: async () => [{ 1: 1 }],
  };

  const res = await getSystemAdminDashboard(mockDb);
  assert.deepEqual(capturedWhere.action.in, ['USER_LOGIN', 'LOGIN_SUCCESS', 'LOGIN']);
  assert.equal(res.recentSuccessfulLogins.length, 1);
  assert.equal(res.recentSuccessfulLogins[0].action, 'USER_LOGIN');
});

test('getTradeDashboard excludes REVOKED authorizations and uses fuelRequest allocation period', async () => {
  let authWhereCaptured: any;
  const mockDb: any = {
    monthlyAllocation: {
      aggregate: async () => ({ _sum: { allocatedLiters: 1000 } }),
      groupBy: async () => [],
    },
    fuelAuthorization: {
      aggregate: async (args: any) => {
        authWhereCaptured = args.where;
        return { _sum: { authorizedLiters: 750 } };
      },
      groupBy: async () => [],
    },
    fuelTransaction: {
      groupBy: async () => [],
      findMany: async () => [],
    },
    fuelType: { findMany: async () => [] },
    fuelStation: { findMany: async () => [] },
    subCity: { findMany: async () => [] },
    farmer: { findMany: async () => [] },
    fuelShortage: {
      groupBy: async () => [{ status: ShortageStatus.REPORTED, _count: { id: 15 } }],
      findMany: async () => [],
    },
    fuelRequest: {
      count: async () => 0,
      findMany: async () => [],
    },
  };

  const res = await getTradeDashboard(5, 2017, mockDb);
  assert.deepEqual(authWhereCaptured.status, { in: [AuthStatus.ACTIVE, AuthStatus.EXHAUSTED] });
  assert.deepEqual(authWhereCaptured.fuelRequest, { periodMonth: 5, periodYear: 2017 });
  assert.equal(res.kpis.totalMonthlyAuthorizedLiters, 750);
  assert.equal(res.shortageSummary.total, 15);
  assert.equal(res.shortageSummary.open, 15);
});

test('getStationDashboard enforces station isolation and counts > 10 via count()', async () => {
  let verificationCountWhere: any;
  const mockDb: any = {
    fuelStation: {
      findUnique: async () => ({ id: 'station-1', name: 'Station One', code: 'ST-1' }),
    },
    fuelTransaction: {
      aggregate: async () => ({ _sum: { quantityLiters: 200 } }),
      groupBy: async () => [],
      findMany: async () => [],
    },
    fuelType: { findMany: async () => [] },
    fuelShortage: {
      count: async () => 12,
      findMany: async () => [],
    },
    verificationLog: {
      count: async (args: any) => {
        verificationCountWhere = args.where;
        return 18;
      },
      findMany: async () => [
        {
          id: 'v1',
          result: VerificationResult.REJECTED,
          rejectionReason: 'Expired',
          createdAt: new Date(),
        },
      ],
    },
  };

  const res = await getStationDashboard('station-1', 5, 2017, mockDb);
  assert.equal(res.kpis.openShortageCount, 12);
  assert.equal(res.kpis.rejectedVerificationCount, 18);
  assert.equal(res.rejectedVerifications.length, 1);
  assert.equal(verificationCountWhere.fuelStationId, 'station-1');
  assert.ok(verificationCountWhere.createdAt.gte instanceof Date);
  assert.ok(verificationCountWhere.createdAt.lt instanceof Date);
  assert.equal(verificationCountWhere.createdAt.lte, undefined);
});

test('getDashboardStats rejects STATION_ADMIN without assigned fuelStationId', async () => {
  let statusCode = 200;
  let body: any;
  const req: any = {
    user: { id: 'u1', role: 'STATION_ADMIN', fuelStationId: null },
    query: {},
  };
  const res: any = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(payload: any) {
      body = payload;
    },
  };

  await getDashboardStats(req, res);
  assert.equal(statusCode, 403);
  assert.equal(body.success, false);
});
