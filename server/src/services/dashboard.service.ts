import prisma from '../config/db.js';
import {
  AuthStatus,
  EligibilityStatus,
  RequestStatus,
  ShortageStatus,
  TransactionStatus,
  UserRole,
  VerificationResult,
} from '@prisma/client';
import {
  addisAbabaTodayBounds,
  currentEthiopian,
  daysInEthiopianMonth,
  ethiopianMonthBounds,
  ethiopianMonthName,
  gregorianToEthiopian,
} from '../utils/ethiopianCalendar.js';
import { getSystemHealthData, SystemHealthData } from './systemHealth.service.js';

export type FarmerUsageCategory = 'NOT_USED' | 'PARTIALLY_USED' | 'FULLY_USED';

export interface ReportingPeriod {
  month: number;
  year: number;
  monthName: string;
  startDate: string;
  endDate: string;
}

export interface FarmerUsageBreakdown {
  totalEligibleFarmers: number;
  notUsedCount: number;
  partiallyUsedCount: number;
  fullyUsedCount: number;
}

export interface FuelTypeConsumption {
  id: string;
  name: string;
  code: string;
  allocatedLiters: number;
  authorizedLiters?: number;
  dispensedLiters: number;
  remainingLiters: number;
  utilizationPercentage: number;
}

export interface SubCityConsumption {
  id: string;
  code: string;
  name: string;
  farmersCount: number;
  allocatedLiters: number;
  dispensedLiters: number;
  utilizationPercentage: number;
}

export interface KebeleConsumption {
  id: string;
  name: string;
  subCityName: string;
  farmersCount: number;
  allocatedLiters: number;
  dispensedLiters: number;
}

export interface DailyTrendPoint {
  ethiopianDay: number;
  label: string;
  liters: number;
  transactions: number;
}

export interface MonthlyTrendPoint {
  month: number;
  label: string;
  liters: number;
  transactions: number;
}

export interface AgricultureDashboardResponse {
  success: true;
  role: 'agriculture';
  period: ReportingPeriod;
  kpis: {
    totalEligibleFarmers: number;
    notUsedFarmers: number;
    partiallyUsedFarmers: number;
    fullyUsedFarmers: number;
    totalAllocatedLiters: number;
    totalDispensedLiters: number;
    remainingLiters: number;
    storedRemainingLiters: number;
    utilizationPercentage: number;
  };
  fuelConsumptionByType: FuelTypeConsumption[];
  consumptionBySubCity: SubCityConsumption[];
  consumptionByKebele: KebeleConsumption[];
  dailyTrend: DailyTrendPoint[];
  monthlyTrend: MonthlyTrendPoint[];
}

export interface TradeDashboardResponse {
  success: true;
  role: 'trade';
  period: ReportingPeriod;
  kpis: {
    totalMonthlyAllocatedLiters: number;
    totalMonthlyAuthorizedLiters: number;
    totalDispensedLiters: number;
    remainingGlobalAllocation: number;
    overallUtilizationPercentage: number;
    distinctFarmersServed: number;
    distinctFarmersNotServed: number;
  };
  distributionByStation: Array<{
    id: string;
    name: string;
    code: string;
    isActive: boolean;
    dispensedLiters: number;
    transactionsCount: number;
    farmersServed: number;
  }>;
  distributionBySubCity: SubCityConsumption[];
  fuelTypeBreakdown: FuelTypeConsumption[];
  dailyTrend: DailyTrendPoint[];
  monthlyTrend: MonthlyTrendPoint[];
  shortageSummary: {
    total: number;
    open: number;
    acknowledged: number;
    resolved: number;
    recent: Array<{
      id: string;
      stationName: string;
      fuelTypeName: string;
      status: ShortageStatus;
      reportedAt: string;
      notes: string | null;
    }>;
  };
  secondaryWorkflow: {
    pendingRequestsCount: number;
    approvedRequestsCount: number;
    recentRequests: Array<{
      id: string;
      requestNumber: string;
      status: RequestStatus;
      totalLitersRequested: number;
      totalLitersApproved: number;
      submittedAt: string;
    }>;
  };
}

export interface StationDashboardResponse {
  success: true;
  role: 'station';
  period: ReportingPeriod;
  station: {
    id: string;
    name: string;
    code: string;
  };
  kpis: {
    todayDispensedLiters: number;
    monthToDateDispensedLiters: number;
    farmersServedToday: number;
    farmersServedThisMonth: number;
    rejectedVerificationCount: number;
    openShortageCount: number;
  };
  fuelTypeBreakdown: FuelTypeConsumption[];
  recentTransactions: Array<{
    id: string;
    litersDispensed: number;
    fuelTypeName: string;
    fuelTypeCode: string;
    farmerCode: string;
    dispensedAt: string;
  }>;
  shortageReports: Array<{
    id: string;
    fuelTypeName: string;
    status: ShortageStatus;
    reportedAt: string;
    notes: string | null;
  }>;
  rejectedVerifications: Array<{
    id: string;
    result: VerificationResult;
    reason: string | null;
    verifiedAt: string;
  }>;
}

export interface SystemAdminDashboardResponse {
  success: true;
  role: 'sysadmin';
  kpis: {
    totalUsers: number;
    activeUsers: number;
    inactiveUsers: number;
    activeFuelStations: number;
    totalFuelStations: number;
  };
  usersByRole: Array<{
    role: UserRole;
    count: number;
  }>;
  recentSuccessfulLogins: Array<{
    id: string;
    action: string;
    actorName: string;
    actorRole: UserRole | null;
    createdAt: string;
  }>;
  auditSecurityActivity: Array<{
    id: string;
    action: string;
    entityType: string;
    actorName: string;
    createdAt: string;
  }>;
  systemHealth: SystemHealthData;
}

export type DashboardResponse =
  | AgricultureDashboardResponse
  | TradeDashboardResponse
  | StationDashboardResponse
  | SystemAdminDashboardResponse;

/**
 * Pure helper: classify a farmer's monthly fuel usage based on allocated and completed dispensed litres.
 */
export function classifyFarmerUsage(allocatedLiters: number, dispensedLiters: number): FarmerUsageCategory {
  if (dispensedLiters <= 0) return 'NOT_USED';
  const remaining = Math.max(0, allocatedLiters - dispensedLiters);
  if (remaining <= 0) return 'FULLY_USED';
  return 'PARTIALLY_USED';
}

/**
 * Pure helper: calculate utilization percentage rounded to 1 decimal place.
 */
export function calculateUtilizationPercentage(dispensedLiters: number, allocatedLiters: number): number {
  if (allocatedLiters <= 0) return 0;
  return Math.round((dispensedLiters / allocatedLiters) * 1000) / 10;
}

/**
 * Pure helper: get Africa/Addis_Ababa start (00:00) and next-day start (00:00) in UTC.
 */
export function getServerTodayBounds(now: Date = new Date()): { start: Date; nextStart: Date; end: Date } {
  const { start, nextStart } = addisAbabaTodayBounds(now);
  return { start, nextStart, end: new Date(nextStart.getTime() - 1) };
}

/**
 * Pure helper: resolve Ethiopian reporting period from optional query parameters.
 */
export function resolveReportingPeriod(
  monthParam?: number,
  yearParam?: number,
  now: Date = new Date()
): ReportingPeriod {
  const current = currentEthiopian(now);
  const month = monthParam && monthParam >= 1 && monthParam <= 13 ? monthParam : current.month;
  const year = yearParam && yearParam >= 2000 && yearParam <= 2100 ? yearParam : current.year;
  const bounds = ethiopianMonthBounds(year, month);
  return {
    month,
    year,
    monthName: ethiopianMonthName(month),
    startDate: bounds.start.toISOString(),
    endDate: bounds.end.toISOString(),
  };
}

export const LOGIN_AUDIT_ACTIONS = ['USER_LOGIN', 'LOGIN_SUCCESS', 'LOGIN'] as const;

export const VALID_MONTHLY_AUTH_STATUSES = [AuthStatus.ACTIVE, AuthStatus.EXHAUSTED] as const;

export function summarizeShortageStatusCounts(
  grouped: Array<{ status: ShortageStatus; _count: { id: number } }>
): { total: number; open: number; acknowledged: number; resolved: number } {
  let total = 0;
  let open = 0;
  let acknowledged = 0;
  let resolved = 0;
  for (const row of grouped) {
    const count = row._count.id;
    total += count;
    if (row.status === ShortageStatus.REPORTED) open += count;
    else if (row.status === ShortageStatus.UNDER_REVIEW || row.status === ShortageStatus.CONFIRMED) {
      acknowledged += count;
    } else if (row.status === ShortageStatus.RESOLVED) resolved += count;
  }
  return { total, open, acknowledged, resolved };
}

export function computeFarmerPopulationMetrics(params: {
  farmers: Array<{ id: string; subCityId: string | null; kebeleId?: string | null }>;
  allocatedByFarmer: Map<string, number>;
  dispensedByFarmer: Map<string, number>;
}): {
  totalFarmers: number;
  notUsedFarmers: number;
  partiallyUsedFarmers: number;
  fullyUsedFarmers: number;
  distinctFarmersServed: number;
  distinctFarmersNotServed: number;
} {
  let notUsedFarmers = 0;
  let partiallyUsedFarmers = 0;
  let fullyUsedFarmers = 0;
  let distinctFarmersServed = 0;

  const seen = new Set<string>();
  for (const farmer of params.farmers) {
    if (seen.has(farmer.id)) continue;
    seen.add(farmer.id);

    const alloc = params.allocatedByFarmer.get(farmer.id) || 0;
    const disp = params.dispensedByFarmer.get(farmer.id) || 0;
    if (disp > 0) distinctFarmersServed += 1;

    const cat = classifyFarmerUsage(alloc, disp);
    if (cat === 'NOT_USED') notUsedFarmers += 1;
    else if (cat === 'PARTIALLY_USED') partiallyUsedFarmers += 1;
    else fullyUsedFarmers += 1;
  }

  const totalFarmers = seen.size;
  return {
    totalFarmers,
    notUsedFarmers,
    partiallyUsedFarmers,
    fullyUsedFarmers,
    distinctFarmersServed,
    distinctFarmersNotServed: Math.max(0, totalFarmers - distinctFarmersServed),
  };
}

export function aggregateSubCityDistribution(params: {
  subCities: Array<{ id: string; code: string; name: string }>;
  farmers: Array<{ id: string; subCityId: string | null }>;
  allocatedByFarmer: Map<string, number>;
  dispensedByFarmer: Map<string, number>;
  countOnlyServed?: boolean;
}): SubCityConsumption[] {
  const stats = new Map<string, { farmers: number; allocated: number; dispensed: number }>();
  const seen = new Set<string>();

  for (const f of params.farmers) {
    if (!f.subCityId || seen.has(f.id)) continue;
    seen.add(f.id);

    const alloc = params.allocatedByFarmer.get(f.id) || 0;
    const disp = params.dispensedByFarmer.get(f.id) || 0;
    const cur = stats.get(f.subCityId) || { farmers: 0, allocated: 0, dispensed: 0 };
    if (!params.countOnlyServed || disp > 0) {
      cur.farmers += 1;
    }
    cur.allocated += alloc;
    cur.dispensed += disp;
    stats.set(f.subCityId, cur);
  }

  return params.subCities.map((sc) => {
    const st = stats.get(sc.id) || { farmers: 0, allocated: 0, dispensed: 0 };
    return {
      id: sc.id,
      code: sc.code,
      name: sc.name,
      farmersCount: st.farmers,
      allocatedLiters: st.allocated,
      dispensedLiters: st.dispensed,
      utilizationPercentage: calculateUtilizationPercentage(st.dispensed, st.allocated),
    };
  });
}

function buildDailyTrend(
  year: number,
  month: number,
  transactions: Array<{ dispensedAt: Date; litersDispensed: number }>
): DailyTrendPoint[] {
  const totalDays = daysInEthiopianMonth(year, month);
  const map = new Map<number, { liters: number; transactions: number }>();
  for (let d = 1; d <= totalDays; d += 1) {
    map.set(d, { liters: 0, transactions: 0 });
  }
  for (const tx of transactions) {
    const eth = gregorianToEthiopian(tx.dispensedAt);
    if (eth.year === year && eth.month === month) {
      const entry = map.get(eth.day);
      if (entry) {
        entry.liters += tx.litersDispensed;
        entry.transactions += 1;
      }
    }
  }
  return Array.from(map.entries()).map(([day, val]) => ({
    ethiopianDay: day,
    label: `${day}`,
    liters: Math.round(val.liters * 100) / 100,
    transactions: val.transactions,
  }));
}

function buildMonthlyTrend(
  year: number,
  transactions: Array<{ dispensedAt: Date; litersDispensed: number }>
): MonthlyTrendPoint[] {
  const map = new Map<number, { liters: number; transactions: number }>();
  for (let m = 1; m <= 13; m += 1) {
    map.set(m, { liters: 0, transactions: 0 });
  }
  for (const tx of transactions) {
    const eth = gregorianToEthiopian(tx.dispensedAt);
    if (eth.year === year) {
      const entry = map.get(eth.month);
      if (entry) {
        entry.liters += tx.litersDispensed;
        entry.transactions += 1;
      }
    }
  }
  return Array.from(map.entries()).map(([m, val]) => ({
    month: m,
    label: ethiopianMonthName(m),
    liters: Math.round(val.liters * 100) / 100,
    transactions: val.transactions,
  }));
}

export async function getAgricultureDashboard(
  monthParam?: number,
  yearParam?: number,
  db: typeof prisma = prisma
): Promise<AgricultureDashboardResponse> {
  const period = resolveReportingPeriod(monthParam, yearParam);
  const monthBounds = ethiopianMonthBounds(period.year, period.month);
  const yearStart = ethiopianMonthBounds(period.year, 1).start;
  const yearNextStart = ethiopianMonthBounds(period.year, 13).nextStart;

  const [
    allocationsByFarmer,
    allocationsByFuelType,
    completedTxByFarmer,
    completedTxByFuelType,
    completedTxInMonth,
    completedTxInYear,
    fuelTypes,
    subCities,
    kebeles,
    farmersWithGeo,
  ] = await Promise.all([
    db.monthlyAllocation.groupBy({
      by: ['farmerId'],
      where: { month: period.month, year: period.year },
      _sum: { allocatedLiters: true, remainingLiters: true },
    }),
    db.monthlyAllocation.groupBy({
      by: ['fuelTypeId'],
      where: { month: period.month, year: period.year },
      _sum: { allocatedLiters: true },
    }),
    db.fuelTransaction.groupBy({
      by: ['farmerId'],
      where: {
        status: TransactionStatus.COMPLETED,
        createdAt: { gte: monthBounds.start, lt: monthBounds.nextStart },
      },
      _sum: { quantityLiters: true },
    }),
    db.fuelTransaction.groupBy({
      by: ['fuelTypeId'],
      where: {
        status: TransactionStatus.COMPLETED,
        createdAt: { gte: monthBounds.start, lt: monthBounds.nextStart },
      },
      _sum: { quantityLiters: true },
    }),
    db.fuelTransaction.findMany({
      where: {
        status: TransactionStatus.COMPLETED,
        createdAt: { gte: monthBounds.start, lt: monthBounds.nextStart },
      },
      select: { createdAt: true, quantityLiters: true, farmerId: true },
    }),
    db.fuelTransaction.findMany({
      where: {
        status: TransactionStatus.COMPLETED,
        createdAt: { gte: yearStart, lt: yearNextStart },
      },
      select: { createdAt: true, quantityLiters: true },
    }),
    db.fuelType.findMany({ where: { isActive: true } }),
    db.subCity.findMany({ select: { id: true, code: true, name: true } }),
    db.kebele.findMany({
      select: { id: true, name: true, subCity: { select: { name: true } } },
    }),
    db.farmer.findMany({
      where: {
        OR: [
          { eligibilityStatus: EligibilityStatus.ELIGIBLE },
          { allocations: { some: { month: period.month, year: period.year } } },
          {
            transactions: {
              some: {
                status: TransactionStatus.COMPLETED,
                createdAt: { gte: monthBounds.start, lt: monthBounds.nextStart },
              },
            },
          },
        ],
      },
      select: { id: true, subCityId: true, kebeleId: true },
    }),
  ]);

  const dispensedByFarmerMap = new Map<string, number>();
  for (const row of completedTxByFarmer) {
    dispensedByFarmerMap.set(row.farmerId, Number(row._sum?.quantityLiters || 0));
  }

  const allocatedByFarmerMap = new Map<string, number>();
  let totalAllocatedLiters = 0;
  let storedRemainingLiters = 0;
  for (const row of allocationsByFarmer) {
    const alloc = Number(row._sum.allocatedLiters || 0);
    const rem = Number(row._sum.remainingLiters || 0);
    allocatedByFarmerMap.set(row.farmerId, alloc);
    totalAllocatedLiters += alloc;
    storedRemainingLiters += rem;
  }

  const farmerMetrics = computeFarmerPopulationMetrics({
    farmers: farmersWithGeo,
    allocatedByFarmer: allocatedByFarmerMap,
    dispensedByFarmer: dispensedByFarmerMap,
  });

  const totalDispensedLiters = Array.from(dispensedByFarmerMap.values()).reduce((a, b) => a + b, 0);
  const remainingLiters = Math.max(0, totalAllocatedLiters - totalDispensedLiters);
  const utilizationPercentage = calculateUtilizationPercentage(totalDispensedLiters, totalAllocatedLiters);

  const allocFuelMap = new Map(
    allocationsByFuelType.map((r) => [r.fuelTypeId, Number(r._sum.allocatedLiters || 0)])
  );
  const dispFuelMap = new Map(
    completedTxByFuelType.map((r) => [r.fuelTypeId, Number(r._sum?.quantityLiters || 0)])
  );

  const fuelConsumptionByType: FuelTypeConsumption[] = fuelTypes.map((ft) => {
    const allocated = allocFuelMap.get(ft.id) || 0;
    const dispensed = dispFuelMap.get(ft.id) || 0;
    return {
      id: ft.id,
      name: ft.name,
      code: ft.code,
      allocatedLiters: allocated,
      dispensedLiters: dispensed,
      remainingLiters: Math.max(0, allocated - dispensed),
      utilizationPercentage: calculateUtilizationPercentage(dispensed, allocated),
    };
  });

  const consumptionBySubCity = aggregateSubCityDistribution({
    subCities,
    farmers: farmersWithGeo,
    allocatedByFarmer: allocatedByFarmerMap,
    dispensedByFarmer: dispensedByFarmerMap,
    countOnlyServed: false,
  });

  const kebeleStats = new Map<string, { farmers: number; allocated: number; dispensed: number }>();

  for (const f of farmersWithGeo) {
    const alloc = allocatedByFarmerMap.get(f.id) || 0;
    const disp = dispensedByFarmerMap.get(f.id) || 0;

    if (f.kebeleId) {
      const kb = kebeleStats.get(f.kebeleId) || { farmers: 0, allocated: 0, dispensed: 0 };
      kb.farmers += 1;
      kb.allocated += alloc;
      kb.dispensed += disp;
      kebeleStats.set(f.kebeleId, kb);
    }
  }

  const consumptionByKebele: KebeleConsumption[] = kebeles
    .map((kb) => {
      const st = kebeleStats.get(kb.id) || { farmers: 0, allocated: 0, dispensed: 0 };
      return {
        id: kb.id,
        name: kb.name,
        subCityName: kb.subCity?.name || '—',
        farmersCount: st.farmers,
        allocatedLiters: st.allocated,
        dispensedLiters: st.dispensed,
      };
    })
    .filter((k) => k.farmersCount > 0 || k.dispensedLiters > 0)
    .sort((a, b) => b.dispensedLiters - a.dispensedLiters)
    .slice(0, 15);

  return {
    success: true,
    role: 'agriculture',
    period,
    kpis: {
      totalEligibleFarmers: farmerMetrics.totalFarmers,
      notUsedFarmers: farmerMetrics.notUsedFarmers,
      partiallyUsedFarmers: farmerMetrics.partiallyUsedFarmers,
      fullyUsedFarmers: farmerMetrics.fullyUsedFarmers,
      totalAllocatedLiters,
      totalDispensedLiters,
      remainingLiters,
      storedRemainingLiters,
      utilizationPercentage,
    },
    fuelConsumptionByType,
    consumptionBySubCity,
    consumptionByKebele,
    dailyTrend: buildDailyTrend(
      period.year,
      period.month,
      completedTxInMonth.map((t) => ({ dispensedAt: t.createdAt, litersDispensed: Number(t.quantityLiters) }))
    ),
    monthlyTrend: buildMonthlyTrend(
      period.year,
      completedTxInYear.map((t) => ({ dispensedAt: t.createdAt, litersDispensed: Number(t.quantityLiters) }))
    ),
  };
}

export function buildStationDistribution(params: {
  stations: Array<{ id: string; name: string; code: string; isActive: boolean }>;
  stationTxMap: Map<string, { liters: number; count: number }>;
  stationFarmersMap: Map<string, Set<string>>;
}): TradeDashboardResponse['distributionByStation'] {
  return params.stations
    .map((st) => {
      const agg = params.stationTxMap.get(st.id) || { liters: 0, count: 0 };
      return {
        id: st.id,
        name: st.name,
        code: st.code,
        isActive: st.isActive,
        dispensedLiters: agg.liters,
        transactionsCount: agg.count,
        farmersServed: params.stationFarmersMap.get(st.id)?.size || 0,
      };
    })
    .filter((st) => st.isActive || st.transactionsCount > 0 || st.dispensedLiters > 0);
}

export async function getTradeDashboard(
  monthParam?: number,
  yearParam?: number,
  db: typeof prisma = prisma
): Promise<TradeDashboardResponse> {
  const period = resolveReportingPeriod(monthParam, yearParam);
  const monthBounds = ethiopianMonthBounds(period.year, period.month);
  const yearStart = ethiopianMonthBounds(period.year, 1).start;
  const yearNextStart = ethiopianMonthBounds(period.year, 13).nextStart;

  const [
    allocationsAgg,
    allocationsByFarmer,
    authorizationsAgg,
    allocationsByFuelType,
    authorizationsByFuelType,
    completedTxByFuelType,
    completedTxByStation,
    completedTxByFarmer,
    completedTxInMonth,
    completedTxInYear,
    fuelTypes,
    stations,
    subCities,
    farmersWithGeo,
    shortageGrouped,
    shortages,
    pendingRequestsCount,
    approvedRequestsCount,
    recentRequests,
  ] = await Promise.all([
    db.monthlyAllocation.aggregate({
      where: { month: period.month, year: period.year },
      _sum: { allocatedLiters: true },
    }),
    db.monthlyAllocation.groupBy({
      by: ['farmerId'],
      where: { month: period.month, year: period.year },
      _sum: { allocatedLiters: true },
    }),
    db.fuelAuthorization.aggregate({
      where: {
        status: { in: [...VALID_MONTHLY_AUTH_STATUSES] },
        fuelRequest: { periodMonth: period.month, periodYear: period.year },
      },
      _sum: { authorizedLiters: true },
    }),
    db.monthlyAllocation.groupBy({
      by: ['fuelTypeId'],
      where: { month: period.month, year: period.year },
      _sum: { allocatedLiters: true },
    }),
    db.fuelAuthorization.groupBy({
      by: ['fuelTypeId'],
      where: {
        status: { in: [...VALID_MONTHLY_AUTH_STATUSES] },
        fuelRequest: { periodMonth: period.month, periodYear: period.year },
      },
      _sum: { authorizedLiters: true },
    }),
    db.fuelTransaction.groupBy({
      by: ['fuelTypeId'],
      where: {
        status: TransactionStatus.COMPLETED,
        createdAt: { gte: monthBounds.start, lt: monthBounds.nextStart },
      },
      _sum: { quantityLiters: true },
    }),
    db.fuelTransaction.groupBy({
      by: ['fuelStationId'],
      where: {
        status: TransactionStatus.COMPLETED,
        createdAt: { gte: monthBounds.start, lt: monthBounds.nextStart },
      },
      _sum: { quantityLiters: true },
      _count: { id: true },
    }),
    db.fuelTransaction.groupBy({
      by: ['farmerId'],
      where: {
        status: TransactionStatus.COMPLETED,
        createdAt: { gte: monthBounds.start, lt: monthBounds.nextStart },
      },
      _sum: { quantityLiters: true },
    }),
    db.fuelTransaction.findMany({
      where: {
        status: TransactionStatus.COMPLETED,
        createdAt: { gte: monthBounds.start, lt: monthBounds.nextStart },
      },
      select: { createdAt: true, quantityLiters: true, fuelStationId: true, farmerId: true },
    }),
    db.fuelTransaction.findMany({
      where: {
        status: TransactionStatus.COMPLETED,
        createdAt: { gte: yearStart, lt: yearNextStart },
      },
      select: { createdAt: true, quantityLiters: true },
    }),
    db.fuelType.findMany({ where: { isActive: true } }),
    db.fuelStation.findMany({ select: { id: true, name: true, code: true, isActive: true } }),
    db.subCity.findMany({ select: { id: true, code: true, name: true } }),
    db.farmer.findMany({
      where: {
        OR: [
          { eligibilityStatus: EligibilityStatus.ELIGIBLE },
          { allocations: { some: { month: period.month, year: period.year } } },
          {
            transactions: {
              some: {
                status: TransactionStatus.COMPLETED,
                createdAt: { gte: monthBounds.start, lt: monthBounds.nextStart },
              },
            },
          },
        ],
      },
      select: { id: true, subCityId: true },
    }),
    db.fuelShortage.groupBy({
      by: ['status'],
      _count: { id: true },
    }),
    db.fuelShortage.findMany({
      take: 10,
      orderBy: { reportedAt: 'desc' },
      include: {
        fuelStation: { select: { name: true } },
        fuelType: { select: { name: true } },
      },
    }),
    db.fuelRequest.count({
      where: { status: { in: [RequestStatus.SUBMITTED, RequestStatus.UNDER_REVIEW] } },
    }),
    db.fuelRequest.count({
      where: { status: { in: [RequestStatus.APPROVED, RequestStatus.PARTIALLY_APPROVED] } },
    }),
    db.fuelRequest.findMany({
      take: 5,
      orderBy: { submittedAt: 'desc' },
      select: {
        id: true,
        requestNumber: true,
        status: true,
        totalLitersRequested: true,
        totalLitersApproved: true,
        submittedAt: true,
      },
    }),
  ]);

  const totalMonthlyAllocatedLiters = Number(allocationsAgg._sum.allocatedLiters || 0);
  const totalMonthlyAuthorizedLiters = Number(authorizationsAgg._sum.authorizedLiters || 0);

  const allocatedByFarmerMap = new Map<string, number>();
  for (const row of allocationsByFarmer) {
    allocatedByFarmerMap.set(row.farmerId, Number(row._sum.allocatedLiters || 0));
  }

  const dispensedByFarmerMap = new Map<string, number>();
  for (const row of completedTxByFarmer) {
    dispensedByFarmerMap.set(row.farmerId, Number(row._sum?.quantityLiters || 0));
  }

  const totalDispensedLiters = Array.from(dispensedByFarmerMap.values()).reduce((a, b) => a + b, 0);
  const remainingGlobalAllocation = Math.max(0, totalMonthlyAllocatedLiters - totalDispensedLiters);
  const overallUtilizationPercentage = calculateUtilizationPercentage(
    totalDispensedLiters,
    totalMonthlyAllocatedLiters
  );

  const farmerMetrics = computeFarmerPopulationMetrics({
    farmers: farmersWithGeo,
    allocatedByFarmer: allocatedByFarmerMap,
    dispensedByFarmer: dispensedByFarmerMap,
  });

  // Station distinct farmers served
  const stationFarmersMap = new Map<string, Set<string>>();
  for (const tx of completedTxInMonth) {
    if (!stationFarmersMap.has(tx.fuelStationId)) {
      stationFarmersMap.set(tx.fuelStationId, new Set());
    }
    stationFarmersMap.get(tx.fuelStationId)!.add(tx.farmerId);
  }
  const stationTxMap = new Map(
    completedTxByStation.map((r) => [
      r.fuelStationId,
      { liters: Number(r._sum?.quantityLiters || 0), count: r._count.id },
    ])
  );

  const distributionByStation = buildStationDistribution({
    stations,
    stationTxMap,
    stationFarmersMap,
  });

  const distributionBySubCity = aggregateSubCityDistribution({
    subCities,
    farmers: farmersWithGeo,
    allocatedByFarmer: allocatedByFarmerMap,
    dispensedByFarmer: dispensedByFarmerMap,
    countOnlyServed: true,
  });

  const allocFuelMap = new Map(
    allocationsByFuelType.map((r) => [r.fuelTypeId, Number(r._sum.allocatedLiters || 0)])
  );
  const authFuelMap = new Map(
    authorizationsByFuelType.map((r) => [r.fuelTypeId, Number(r._sum.authorizedLiters || 0)])
  );
  const dispFuelMap = new Map(
    completedTxByFuelType.map((r) => [r.fuelTypeId, Number(r._sum?.quantityLiters || 0)])
  );

  const fuelTypeBreakdown: FuelTypeConsumption[] = fuelTypes.map((ft) => {
    const allocated = allocFuelMap.get(ft.id) || 0;
    const authorized = authFuelMap.get(ft.id) || 0;
    const dispensed = dispFuelMap.get(ft.id) || 0;
    return {
      id: ft.id,
      name: ft.name,
      code: ft.code,
      allocatedLiters: allocated,
      authorizedLiters: authorized,
      dispensedLiters: dispensed,
      remainingLiters: Math.max(0, allocated - dispensed),
      utilizationPercentage: calculateUtilizationPercentage(dispensed, allocated),
    };
  });

  const shortageCounts = summarizeShortageStatusCounts(shortageGrouped);

  return {
    success: true,
    role: 'trade',
    period,
    kpis: {
      totalMonthlyAllocatedLiters,
      totalMonthlyAuthorizedLiters,
      totalDispensedLiters,
      remainingGlobalAllocation,
      overallUtilizationPercentage,
      distinctFarmersServed: farmerMetrics.distinctFarmersServed,
      distinctFarmersNotServed: farmerMetrics.distinctFarmersNotServed,
    },
    distributionByStation,
    distributionBySubCity,
    fuelTypeBreakdown,
    dailyTrend: buildDailyTrend(
      period.year,
      period.month,
      completedTxInMonth.map((t) => ({ dispensedAt: t.createdAt, litersDispensed: Number(t.quantityLiters) }))
    ),
    monthlyTrend: buildMonthlyTrend(
      period.year,
      completedTxInYear.map((t) => ({ dispensedAt: t.createdAt, litersDispensed: Number(t.quantityLiters) }))
    ),
    shortageSummary: {
      total: shortageCounts.total,
      open: shortageCounts.open,
      acknowledged: shortageCounts.acknowledged,
      resolved: shortageCounts.resolved,
      recent: shortages.map((s) => ({
        id: s.id,
        stationName: s.fuelStation.name,
        fuelTypeName: s.fuelType.name,
        status: s.status,
        reportedAt: s.reportedAt.toISOString(),
        notes: s.notes,
      })),
    },
    secondaryWorkflow: {
      pendingRequestsCount,
      approvedRequestsCount,
      recentRequests: recentRequests.map((r) => ({
        id: r.id,
        requestNumber: r.requestNumber,
        status: r.status,
        totalLitersRequested: Number(r.totalLitersRequested),
        totalLitersApproved: Number(r.totalLitersApproved || 0),
        submittedAt: r.submittedAt.toISOString(),
      })),
    },
  };
}

export async function getStationDashboard(
  fuelStationId: string,
  monthParam?: number,
  yearParam?: number,
  db: typeof prisma = prisma
): Promise<StationDashboardResponse> {
  const period = resolveReportingPeriod(monthParam, yearParam);
  const monthBounds = ethiopianMonthBounds(period.year, period.month);
  const todayBounds = getServerTodayBounds();

  const [
    station,
    todayAgg,
    monthAgg,
    todayFarmersGroup,
    monthFarmersGroup,
    fuelTypeGroup,
    fuelTypes,
    recentTransactions,
    openShortageCount,
    shortageReports,
    rejectedVerificationCount,
    rejectedVerifications,
  ] = await Promise.all([
    db.fuelStation.findUnique({
      where: { id: fuelStationId },
      select: { id: true, name: true, code: true },
    }),
    db.fuelTransaction.aggregate({
      where: {
        fuelStationId,
        status: TransactionStatus.COMPLETED,
        createdAt: { gte: todayBounds.start, lt: todayBounds.nextStart },
      },
      _sum: { quantityLiters: true },
    }),
    db.fuelTransaction.aggregate({
      where: {
        fuelStationId,
        status: TransactionStatus.COMPLETED,
        createdAt: { gte: monthBounds.start, lt: monthBounds.nextStart },
      },
      _sum: { quantityLiters: true },
    }),
    db.fuelTransaction.groupBy({
      by: ['farmerId'],
      where: {
        fuelStationId,
        status: TransactionStatus.COMPLETED,
        createdAt: { gte: todayBounds.start, lt: todayBounds.nextStart },
      },
    }),
    db.fuelTransaction.groupBy({
      by: ['farmerId'],
      where: {
        fuelStationId,
        status: TransactionStatus.COMPLETED,
        createdAt: { gte: monthBounds.start, lt: monthBounds.nextStart },
      },
    }),
    db.fuelTransaction.groupBy({
      by: ['fuelTypeId'],
      where: {
        fuelStationId,
        status: TransactionStatus.COMPLETED,
        createdAt: { gte: monthBounds.start, lt: monthBounds.nextStart },
      },
      _sum: { quantityLiters: true },
    }),
    db.fuelType.findMany({ where: { isActive: true } }),
    db.fuelTransaction.findMany({
      where: {
        fuelStationId,
        status: TransactionStatus.COMPLETED,
      },
      take: 10,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        quantityLiters: true,
        createdAt: true,
        fuelType: { select: { name: true, code: true } },
        farmer: { select: { farmerCode: true } },
      },
    }),
    db.fuelShortage.count({
      where: {
        fuelStationId,
        status: { in: [ShortageStatus.REPORTED, ShortageStatus.UNDER_REVIEW, ShortageStatus.CONFIRMED] },
      },
    }),
    db.fuelShortage.findMany({
      where: { fuelStationId },
      take: 10,
      orderBy: { reportedAt: 'desc' },
      select: {
        id: true,
        status: true,
        reportedAt: true,
        notes: true,
        fuelType: { select: { name: true } },
      },
    }),
    db.verificationLog.count({
      where: {
        fuelStationId,
        result: VerificationResult.REJECTED,
        createdAt: { gte: monthBounds.start, lt: monthBounds.nextStart },
      },
    }),
    db.verificationLog.findMany({
      where: {
        fuelStationId,
        result: VerificationResult.REJECTED,
        createdAt: { gte: monthBounds.start, lt: monthBounds.nextStart },
      },
      take: 10,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        result: true,
        rejectionReason: true,
        createdAt: true,
      },
    }),
  ]);

  const dispFuelMap = new Map(
    fuelTypeGroup.map((r) => [r.fuelTypeId, Number(r._sum?.quantityLiters || 0)])
  );

  const fuelTypeBreakdown: FuelTypeConsumption[] = fuelTypes.map((ft) => {
    const dispensed = dispFuelMap.get(ft.id) || 0;
    return {
      id: ft.id,
      name: ft.name,
      code: ft.code,
      allocatedLiters: 0,
      dispensedLiters: dispensed,
      remainingLiters: 0,
      utilizationPercentage: 0,
    };
  });

  return {
    success: true,
    role: 'station',
    period,
    station: station || { id: fuelStationId, name: 'Assigned Station', code: '—' },
    kpis: {
      todayDispensedLiters: Number(todayAgg._sum?.quantityLiters || 0),
      monthToDateDispensedLiters: Number(monthAgg._sum?.quantityLiters || 0),
      farmersServedToday: todayFarmersGroup.length,
      farmersServedThisMonth: monthFarmersGroup.length,
      rejectedVerificationCount,
      openShortageCount,
    },
    fuelTypeBreakdown,
    recentTransactions: recentTransactions.map((tx) => ({
      id: tx.id,
      litersDispensed: Number(tx.quantityLiters),
      fuelTypeName: tx.fuelType.name,
      fuelTypeCode: tx.fuelType.code,
      farmerCode: tx.farmer.farmerCode,
      dispensedAt: tx.createdAt.toISOString(),
    })),
    shortageReports: shortageReports.map((s) => ({
      id: s.id,
      fuelTypeName: s.fuelType.name,
      status: s.status,
      reportedAt: s.reportedAt.toISOString(),
      notes: s.notes,
    })),
    rejectedVerifications: rejectedVerifications.map((v) => ({
      id: v.id,
      result: v.result,
      reason: v.rejectionReason,
      verifiedAt: v.createdAt.toISOString(),
    })),
  };
}

export async function getSystemAdminDashboard(
  db: typeof prisma = prisma
): Promise<SystemAdminDashboardResponse> {
  const [
    totalUsers,
    activeUsers,
    inactiveUsers,
    usersByRoleGroup,
    activeFuelStations,
    totalFuelStations,
    recentSuccessfulLogins,
    auditSecurityActivity,
    systemHealth,
  ] = await Promise.all([
    db.user.count(),
    db.user.count({ where: { isActive: true } }),
    db.user.count({ where: { isActive: false } }),
    db.user.groupBy({
      by: ['role'],
      _count: { id: true },
    }),
    db.fuelStation.count({ where: { isActive: true } }),
    db.fuelStation.count(),
    db.auditLog.findMany({
      where: { action: { in: [...LOGIN_AUDIT_ACTIONS] } },
      take: 8,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        action: true,
        createdAt: true,
        user: { select: { fullName: true, role: true } },
      },
    }),
    db.auditLog.findMany({
      take: 12,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        action: true,
        entityType: true,
        createdAt: true,
        user: { select: { fullName: true } },
      },
    }),
    getSystemHealthData(db),
  ]);

  return {
    success: true,
    role: 'sysadmin',
    kpis: {
      totalUsers,
      activeUsers,
      inactiveUsers,
      activeFuelStations,
      totalFuelStations,
    },
    usersByRole: usersByRoleGroup.map((r) => ({
      role: r.role,
      count: r._count.id,
    })),
    recentSuccessfulLogins: recentSuccessfulLogins.map((l) => ({
      id: l.id,
      action: l.action,
      actorName: l.user?.fullName || 'System',
      actorRole: l.user?.role || null,
      createdAt: l.createdAt.toISOString(),
    })),
    auditSecurityActivity: auditSecurityActivity.map((a) => ({
      id: a.id,
      action: a.action,
      entityType: a.entityType,
      actorName: a.user?.fullName || 'System',
      createdAt: a.createdAt.toISOString(),
    })),
    systemHealth,
  };
}
