export interface ReportingPeriod {
  month: number;
  year: number;
  monthName: string;
  startDate: string;
  endDate: string;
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

export interface AgricultureDashboardData {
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

export interface TradeDashboardData {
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
      status: string;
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
      status: string;
      totalLitersRequested: number;
      totalLitersApproved: number;
      submittedAt: string;
    }>;
  };
}

export interface StationDashboardData {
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
    status: string;
    reportedAt: string;
    notes: string | null;
  }>;
  rejectedVerifications: Array<{
    id: string;
    result: string;
    reason: string | null;
    verifiedAt: string;
  }>;
}

export interface SystemAdminDashboardData {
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
    role: string;
    count: number;
  }>;
  recentSuccessfulLogins: Array<{
    id: string;
    action: string;
    actorName: string;
    actorRole: string | null;
    createdAt: string;
  }>;
  auditSecurityActivity: Array<{
    id: string;
    action: string;
    entityType: string;
    actorName: string;
    createdAt: string;
  }>;
  systemHealth: {
    status: 'HEALTHY' | 'DEGRADED';
    database: 'CONNECTED' | 'DISCONNECTED';
    uptimeSeconds: number;
    memoryUsageMb: number;
    timestamp: string;
  };
}

export type DashboardData =
  | AgricultureDashboardData
  | TradeDashboardData
  | StationDashboardData
  | SystemAdminDashboardData;
