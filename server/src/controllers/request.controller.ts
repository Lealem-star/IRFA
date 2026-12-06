import { Response } from 'express';
import prisma from '../config/db.js';
import { AuthenticatedRequest } from '../types/auth.js';
import {
  createFuelRequestSchema,
  updateFuelRequestSchema,
  reviewFuelRequestSchema,
  resubmitFuelRequestSchema,
} from '../validators/request.validator.js';
import { logAudit } from '../middleware/audit.js';
import { currentEthiopian, ethiopianMonthName } from '../utils/ethiopianCalendar.js';
import { RequestStatus, ItemStatus } from '@prisma/client';

/**
 * Lightweight notification summary for Topbar badge count.
 */
export const getRequestNotifications = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const role = req.user?.role;
    if (role === 'TRADE_OFFICE') {
      const where = { status: { in: [RequestStatus.SUBMITTED, RequestStatus.UNDER_REVIEW] } };
      const [count, latest] = await Promise.all([
        prisma.fuelRequest.count({ where }),
        prisma.fuelRequest.findFirst({
          where,
          orderBy: { submittedAt: 'desc' },
          select: { id: true, requestNumber: true, title: true, status: true, submittedAt: true },
        }),
      ]);
      res.json({ success: true, count, latest });
      return;
    }

    if (role === 'AGRICULTURE_OFFICE') {
      const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      const where = {
        OR: [
          { status: RequestStatus.RETURNED },
          {
            status: { in: [RequestStatus.APPROVED, RequestStatus.PARTIALLY_APPROVED, RequestStatus.REJECTED] },
            reviewedAt: { gte: sevenDaysAgo },
          },
        ],
      };
      const [count, latest] = await Promise.all([
        prisma.fuelRequest.count({ where }),
        prisma.fuelRequest.findFirst({
          where,
          orderBy: [{ reviewedAt: 'desc' }, { submittedAt: 'desc' }],
          select: { id: true, requestNumber: true, title: true, status: true, reviewedAt: true, submittedAt: true },
        }),
      ]);
      res.json({ success: true, count, latest });
      return;
    }

    res.json({ success: true, count: 0, latest: null });
  } catch (error) {
    console.error('Failed to retrieve request notifications:', error);
    res.status(500).json({ success: false, message: 'Failed to retrieve request notifications' });
  }
};

/**
 * List fuel requests with filtering, pagination, and history.
 */
export const listRequests = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { status, month, year, subCityId, search, page = '1', limit = '15' } = req.query;

    const where: any = {};
    if (status) where.status = status as RequestStatus;
    if (month) where.periodMonth = parseInt(month as string);
    if (year) where.periodYear = parseInt(year as string);

    if (subCityId) {
      where.items = {
        some: {
          farmer: {
            OR: [
              { subCityId: subCityId as string },
              { kebele: { subCityId: subCityId as string } },
            ],
          },
        },
      };
    }

    if (search) {
      where.OR = [
        { requestNumber: { contains: search as string } },
        { title: { contains: search as string } },
        {
          items: {
            some: {
              farmer: {
                OR: [
                  { fullName: { contains: search as string } },
                  { farmerCode: { contains: search as string } },
                ],
              },
            },
          },
        },
      ];
    }

    const skip = (parseInt(page as string) - 1) * parseInt(limit as string);
    const take = parseInt(limit as string);

    const [total, requests] = await Promise.all([
      prisma.fuelRequest.count({ where }),
      prisma.fuelRequest.findMany({
        where,
        skip,
        take,
        include: {
          submittedBy: {
            select: { id: true, fullName: true, username: true, role: true },
          },
          reviewedBy: {
            select: { id: true, fullName: true, username: true, role: true },
          },
          history: {
            select: {
              id: true,
              action: true,
              fromStatus: true,
              toStatus: true,
              feedback: true,
              createdAt: true,
              actor: {
                select: { id: true, fullName: true, username: true, role: true },
              },
            },
            orderBy: { createdAt: 'desc' },
          },
          items: {
            select: {
              id: true,
              requestedLiters: true,
              approvedLiters: true,
              itemStatus: true,
              fuelType: {
                select: { id: true, name: true, code: true },
              },
            },
          },
        },
        orderBy: { submittedAt: 'desc' },
      }),
    ]);

    res.json({
      success: true,
      data: requests,
      pagination: {
        total,
        page: parseInt(page as string),
        limit: take,
        totalPages: Math.ceil(total / take),
      },
    });
  } catch (error) {
    console.error('Failed to retrieve fuel requests:', error);
    res.status(500).json({ success: false, message: 'Failed to retrieve fuel requests', error });
  }
};

export const getMonthName = (month: number): string => ethiopianMonthName(month);

const LOCKING_REQUEST_STATUSES: RequestStatus[] = [
  RequestStatus.SUBMITTED,
  RequestStatus.UNDER_REVIEW,
  RequestStatus.APPROVED,
  RequestStatus.PARTIALLY_APPROVED,
];

function positiveLiters(value: unknown): number | null {
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

export function resolveFarmerQuota(farmer: any): number {
  return (
    positiveLiters(farmer.declaredFuelLiters) ??
    positiveLiters(farmer.irrigationProfile?.declaredFuelLiters) ??
    0
  );
}

export function resolveFarmerFuelType(farmer: any, fuelTypes: any[]): any {
  const pumpFuel = (farmer.irrigationProfile?.pumpFuelType || '').toLowerCase();
  if (pumpFuel.includes('benz') || pumpFuel.includes('petrol') || pumpFuel.includes('gas')) {
    return fuelTypes.find((f) => f.name.toLowerCase().includes('benz') || f.code.toLowerCase().includes('benz')) || null;
  }
  return fuelTypes.find((f) => f.name.toLowerCase().includes('diesel') || f.code.toLowerCase().includes('diesel')) || null;
}

/** The station is only the current sub-city assignment. Older coupons and a default station are not used. */
export function stationForSubCity(subCityId: string | null | undefined, subCityStationMap: Map<string, any>): any | null {
  if (!subCityId) return null;
  return subCityStationMap.get(subCityId) || null;
}

export function planFarmerFuel(farmer: any, fuelTypes: any[]): {
  lines: Array<{ fuelType: any; liters: number; label: string }>;
  blockReason: string | null;
} {
  const pump = String(farmer.irrigationProfile?.pumpFuelType || '').trim();
  const dieselType = fuelTypes.find((f) => f.name.toLowerCase().includes('diesel') || f.code.toLowerCase().includes('diesel'));
  const benzeneType = fuelTypes.find((f) => f.name.toLowerCase().includes('benz') || f.code.toLowerCase().includes('benz'));
  const dieselLiters = positiveLiters(farmer.declaredDieselLiters) ?? positiveLiters(farmer.irrigationProfile?.declaredDieselLiters);
  const benzeneLiters = positiveLiters(farmer.declaredBenzeneLiters) ?? positiveLiters(farmer.irrigationProfile?.declaredBenzeneLiters);

  if (pump === 'Both') {
    if (!dieselType || !benzeneType) {
      return { lines: [], blockReason: 'Diesel and Benzene are not both configured.' };
    }
    if (!dieselLiters || !benzeneLiters) {
      return { lines: [], blockReason: 'This farmer uses both fuels, but Diesel and Benzene amounts are not both recorded.' };
    }
    return {
      lines: [
        { fuelType: dieselType, liters: dieselLiters, label: 'Diesel' },
        { fuelType: benzeneType, liters: benzeneLiters, label: 'Benzene' },
      ],
      blockReason: null,
    };
  }

  const quota = resolveFarmerQuota(farmer);
  const fuelType = resolveFarmerFuelType(farmer, fuelTypes);
  if (!quota) {
    return { lines: [], blockReason: 'No monthly fuel amount is recorded on this farmer.' };
  }
  if (!fuelType) {
    return { lines: [], blockReason: 'No matching fuel type is configured for this farmer.' };
  }
  return { lines: [{ fuelType, liters: quota, label: fuelType.name }], blockReason: null };
}

/**
 * Get monthly allocation builder data organized hierarchically: Sub-city -> Kebele -> Farmer.
 * Derives authoritative quotas, fixed station assignments, and calculates totals.
 */
export const getMonthlyAllocationBuilderData = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const today = currentEthiopian();
    const month = req.query.month ? parseInt(req.query.month as string) : today.month;
    const year = req.query.year ? parseInt(req.query.year as string) : today.year;
    const title = `${getMonthName(month)} ${year} Fuel Requirement`;

    // 1. Check existing fuel requests for this period and find already submitted farmers
    const existingRequests = await prisma.fuelRequest.findMany({
      where: {
        periodMonth: month,
        periodYear: year,
        status: { notIn: [RequestStatus.REJECTED] },
      },
      select: {
        id: true,
        requestNumber: true,
        title: true,
        status: true,
        totalFarmersCount: true,
        totalLitersRequested: true,
        items: {
          select: {
            farmerId: true,
          },
        },
      },
    });

    const alreadySubmittedFarmerIds = new Set<string>();
    existingRequests.forEach((existing) => {
      if (!LOCKING_REQUEST_STATUSES.includes(existing.status)) return;
      existing.items.forEach((item) => alreadySubmittedFarmerIds.add(item.farmerId));
    });

    // 2. Fetch fuel types
    const fuelTypes = await prisma.fuelType.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
    });

    // 3. Fetch fuel stations and sub-city mappings
    const stations = await prisma.fuelStation.findMany({
      where: { isActive: true },
      select: { id: true, name: true, code: true, location: true },
    });
    const subCityStationAssignments = await prisma.stationSubCityAssignment.findMany({
      where: { status: 'ACTIVE' },
      include: { fuelStation: { select: { id: true, name: true, code: true, location: true } } },
    });

    const subCityStationMap = new Map<string, any>();
    [...subCityStationAssignments]
      .sort((a, b) => new Date(b.assignedAt).getTime() - new Date(a.assignedAt).getTime())
      .forEach((sc) => {
        if (!subCityStationMap.has(sc.subCityId)) subCityStationMap.set(sc.subCityId, sc.fuelStation);
      });

    // 4. Fetch all sub-cities with kebeles
    const subCities = await prisma.subCity.findMany({
      orderBy: { name: 'asc' },
      include: {
        kebeles: {
          orderBy: { name: 'asc' },
        },
      },
    });

    // 5. Fetch all eligible farmers with profiles
    const farmers = await prisma.farmer.findMany({
      where: {
        eligibilityStatus: 'ELIGIBLE',
        isActive: true,
      },
      include: {
        kebele: {
          include: { subCity: true },
        },
        subCity: true,
        irrigationProfile: true,
        allocations: {
          orderBy: [{ year: 'desc' }, { month: 'desc' }],
          take: 1,
        },
        authorizations: {
          include: {
            assignments: {
              include: {
                fuelStation: { select: { id: true, name: true, code: true, location: true } },
              },
            },
          },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
      orderBy: [{ fullName: 'asc' }],
    });

    // 6. Group farmers into Sub-City -> Kebele -> Farmer tree
    const subCityDataMap = new Map<string, any>();
    for (const sc of subCities) {
      const assignedStation = subCityStationMap.get(sc.id) || null;
      subCityDataMap.set(sc.id, {
        id: sc.id,
        code: sc.code,
        name: sc.name,
        nameAmharic: sc.nameAmharic,
        primaryStation: assignedStation,
        kebeles: [],
        totalFarmers: 0,
        totalLiters: 0,
        dieselLiters: 0,
        benzeneLiters: 0,
      });
    }

    const kebeleDataMap = new Map<string, any>();
    for (const sc of subCities) {
      for (const k of sc.kebeles) {
        const kObj = {
          id: k.id,
          code: k.code,
          name: k.name,
          subCityId: sc.id,
          subCityName: sc.name,
          farmers: [] as any[],
          totalFarmers: 0,
          totalLiters: 0,
          dieselLiters: 0,
          benzeneLiters: 0,
        };
        kebeleDataMap.set(k.id, kObj);
        subCityDataMap.get(sc.id)?.kebeles.push(kObj);
      }
    }

    // Process each farmer
    const stationTotalsMap = new Map<string, any>();
    stations.forEach((s) => {
      stationTotalsMap.set(s.id, {
        stationId: s.id,
        stationName: s.name,
        stationCode: s.code,
        location: s.location,
        farmerCount: 0,
        dieselLiters: 0,
        benzeneLiters: 0,
        totalLiters: 0,
      });
    });

    let overallTotalFarmers = 0;
    let overallDieselLiters = 0;
    let overallBenzeneLiters = 0;

    const blockedFarmers: Array<{
      farmerId: string;
      farmerCode: string;
      fullName: string;
      kebeleName: string;
      subCityName: string;
      reason: string;
    }> = [];

    for (const f of farmers) {
      const plan = planFarmerFuel(f, fuelTypes);
      const subCityIdForStation = f.subCityId || f.kebele?.subCityId || null;
      const station = stationForSubCity(subCityIdForStation, subCityStationMap);
      if (plan.blockReason) {
        blockedFarmers.push({
          farmerId: f.id,
          farmerCode: f.farmerCode,
          fullName: f.fullName,
          kebeleName: f.kebele?.name || 'Unknown Kebele',
          subCityName: f.subCity?.name || f.kebele?.subCity?.name || 'Unknown Sub-City',
          reason: plan.blockReason,
        });
        continue;
      }

      const isBoth = plan.lines.length === 2;
      const quota = isBoth ? 0 : plan.lines[0].liters;
      const isAlreadySubmitted = alreadySubmittedFarmerIds.has(f.id);
      const dieselLine = plan.lines.find((line) => line.label === 'Diesel');
      const benzeneLine = plan.lines.find((line) => line.label === 'Benzene');

      if (isBoth && dieselLine && benzeneLine) {
        const dQuota = dieselLine.liters;
        const bQuota = benzeneLine.liters;
        const dieselFuelType = dieselLine.fuelType;
        const benzeneFuelType = benzeneLine.fuelType;

        const baseEntry = {
          farmerCode: f.farmerCode,
          phone: f.phone,
          nationalId: f.nationalId,
          kebeleId: f.kebeleId,
          kebeleName: f.kebele?.name || 'Unknown Kebele',
          subCityId: f.subCityId || f.kebele?.subCityId || '',
          subCityName: f.subCity?.name || f.kebele?.subCity?.name || 'Unknown Sub-City',
          subCityNameAmharic: f.subCity?.nameAmharic || f.kebele?.subCity?.nameAmharic || null,
          primaryCrop: f.irrigationProfile?.primaryCrops || 'Irrigated Vegetables & Teff',
          landSizeHectares: f.irrigationProfile?.landSizeHectares != null ? Number(f.irrigationProfile.landSizeHectares) : null,
          pumpFuelType: 'Both',
          pumpHorsepower: f.irrigationProfile?.pumpHorsepower || null,
          pumpModel: f.irrigationProfile?.pumpModel || null,
          assignedStation: station,
          isAlreadySubmitted,
        };

        const dieselEntry = {
          ...baseEntry,
          id: `${f.id}__diesel`,
          farmerId: f.id,
          fullName: `${f.fullName} (ናፍጣ)`,
          fuelTypeId: dieselFuelType.id,
          fuelTypeName: dieselFuelType.name,
          fuelTypeCode: dieselFuelType.code,
          monthlyQuota: dQuota,
        };

        const benzeneEntry = {
          ...baseEntry,
          id: `${f.id}__benzene`,
          farmerId: f.id,
          fullName: `${f.fullName} (ቤንዚል)`,
          fuelTypeId: benzeneFuelType.id,
          fuelTypeName: benzeneFuelType.name,
          fuelTypeCode: benzeneFuelType.code,
          monthlyQuota: bQuota,
        };

        overallTotalFarmers++;
        overallDieselLiters += dQuota;
        overallBenzeneLiters += bQuota;

        // Add to Kebele
        const kObj = kebeleDataMap.get(f.kebeleId);
        if (kObj) {
          kObj.farmers.push(dieselEntry, benzeneEntry);
          kObj.totalFarmers++;
          kObj.totalLiters += (dQuota + bQuota);
          kObj.dieselLiters += dQuota;
          kObj.benzeneLiters += bQuota;
        }

        // Add to SubCity
        const scId = f.subCityId || f.kebele?.subCityId;
        if (scId && subCityDataMap.has(scId)) {
          const scObj = subCityDataMap.get(scId);
          scObj.totalFarmers++;
          scObj.totalLiters += (dQuota + bQuota);
          scObj.dieselLiters += dQuota;
          scObj.benzeneLiters += bQuota;
        }

        // Add to Station total
        if (station && stationTotalsMap.has(station.id)) {
          const stObj = stationTotalsMap.get(station.id);
          stObj.farmerCount++;
          stObj.totalLiters += (dQuota + bQuota);
          stObj.dieselLiters += dQuota;
          stObj.benzeneLiters += bQuota;
        }
      } else {
        const fuelType = plan.lines[0].fuelType;
        const isBenzene = fuelType.name.toLowerCase().includes('benz');

        const farmerEntry = {
          id: f.id,
          farmerId: f.id,
          farmerCode: f.farmerCode,
          fullName: f.fullName,
          phone: f.phone,
          nationalId: f.nationalId,
          kebeleId: f.kebeleId,
          kebeleName: f.kebele?.name || 'Unknown Kebele',
          subCityId: f.subCityId || f.kebele?.subCityId || '',
          subCityName: f.subCity?.name || f.kebele?.subCity?.name || 'Unknown Sub-City',
          subCityNameAmharic: f.subCity?.nameAmharic || f.kebele?.subCity?.nameAmharic || null,
          primaryCrop: f.irrigationProfile?.primaryCrops || 'Irrigated Vegetables & Teff',
          landSizeHectares: f.irrigationProfile?.landSizeHectares != null ? Number(f.irrigationProfile.landSizeHectares) : null,
          pumpFuelType: f.irrigationProfile?.pumpFuelType || (isBenzene ? 'Benzene' : 'Diesel'),
          pumpHorsepower: f.irrigationProfile?.pumpHorsepower || null,
          pumpModel: f.irrigationProfile?.pumpModel || null,
          fuelTypeId: fuelType.id,
          fuelTypeName: fuelType.name,
          fuelTypeCode: fuelType.code,
          monthlyQuota: quota,
          assignedStation: station,
          isAlreadySubmitted,
        };

        overallTotalFarmers++;
        if (isBenzene) {
          overallBenzeneLiters += quota;
        } else {
          overallDieselLiters += quota;
        }

        // Add to Kebele
        const kObj = kebeleDataMap.get(f.kebeleId);
        if (kObj) {
          kObj.farmers.push(farmerEntry);
          kObj.totalFarmers++;
          kObj.totalLiters += quota;
          if (isBenzene) kObj.benzeneLiters += quota;
          else kObj.dieselLiters += quota;
        }

        // Add to SubCity
        const scId = f.subCityId || f.kebele?.subCityId;
        if (scId && subCityDataMap.has(scId)) {
          const scObj = subCityDataMap.get(scId);
          scObj.totalFarmers++;
          scObj.totalLiters += quota;
          if (isBenzene) scObj.benzeneLiters += quota;
          else scObj.dieselLiters += quota;
        }

        // Add to Station total
        if (station && stationTotalsMap.has(station.id)) {
          const stObj = stationTotalsMap.get(station.id);
          stObj.farmerCount++;
          stObj.totalLiters += quota;
          if (isBenzene) stObj.benzeneLiters += quota;
          else stObj.dieselLiters += quota;
        }
      }
    }

    res.json({
      success: true,
      data: {
        title,
        periodMonth: month,
        periodYear: year,
        periodName: `${getMonthName(month)} ${year}`,
        summary: {
          totalEligibleFarmers: overallTotalFarmers,
          totalFuelDemandLiters: overallDieselLiters + overallBenzeneLiters,
          totalDieselLiters: overallDieselLiters,
          totalBenzeneLiters: overallBenzeneLiters,
          alreadySubmittedCount: alreadySubmittedFarmerIds.size,
          availableCount: overallTotalFarmers - alreadySubmittedFarmerIds.size,
          blockedCount: blockedFarmers.length,
        },
        blockedFarmers,
        subCities: Array.from(subCityDataMap.values()),
        stationSummary: Array.from(stationTotalsMap.values()).filter((s) => s.farmerCount > 0),
        existingRequests: existingRequests.map((r) => ({
          id: r.id,
          requestNumber: r.requestNumber,
          title: r.title,
          status: r.status,
          totalFarmersCount: r.totalFarmersCount,
          totalLitersRequested: Number(r.totalLitersRequested),
        })),
      },
    });
  } catch (error: any) {
    console.error('Failed to get monthly allocation builder data:', error);
    res.status(500).json({ success: false, message: 'Failed to retrieve monthly allocation builder data', error: error?.message || error });
  }
};

/**
 * Get detailed request by ID including full audit & decision history.
 */
export const getRequestById = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const request = await prisma.fuelRequest.findUnique({
      where: { id },
      include: {
        submittedBy: {
          select: { id: true, fullName: true, username: true, role: true },
        },
        reviewedBy: {
          select: { id: true, fullName: true, username: true, role: true },
        },
        history: {
          include: {
            actor: {
              select: { id: true, fullName: true, username: true, role: true },
            },
          },
          orderBy: { createdAt: 'desc' },
        },
        items: {
          include: {
            farmer: {
              include: {
                kebele: { include: { location: true, subCity: true } },
                subCity: true,
                irrigationProfile: true,
              },
            },
            fuelType: true,
            authorization: {
              include: {
                assignments: {
                  include: { fuelStation: true },
                },
              },
            },
          },
        },
      },
    });

    if (!request) {
      res.status(404).json({ success: false, message: 'Fuel request not found' });
      return;
    }

    // Look up the authoritative submission/resubmission snapshot (skip small trade decision snapshots)
    let snapshot: any = null;
    for (const h of request.history) {
      if (!h.snapshotData || !h.snapshotData.trim().startsWith('{')) continue;
      try {
        const parsed = JSON.parse(h.snapshotData);
        if (parsed && parsed.administrativeBreakdown) {
          snapshot = parsed;
          break;
        }
      } catch (e) {
        console.warn('Failed to parse snapshotData JSON', e);
      }
    }

    // Reconstruct snapshot if not present or legacy
    if (!snapshot || !snapshot.administrativeBreakdown) {
      const subCityMap: Record<string, any> = {};
      const stationMap: Record<string, any> = {};

      // Fetch active station subcity assignments for lookup
      const subCityAssignments = await prisma.stationSubCityAssignment.findMany({
        where: { status: 'ACTIVE' },
        include: { fuelStation: true },
      });
      const scMap = new Map<string, any>();
      subCityAssignments.forEach((a) => scMap.set(a.subCityId, a.fuelStation));

      for (const item of request.items) {
        const scName = item.farmer.subCity?.name || item.farmer.kebele.subCity?.name || 'Default Sub-City';
        const scId = item.farmer.subCityId || item.farmer.kebele.subCityId || 'default-sc';
        const kbName = item.farmer.kebele.name || 'Default Kebele';
        const liters = Number(item.requestedLiters);
        const isBenzene = item.fuelType.name.toLowerCase().includes('benz');

        if (!subCityMap[scId]) {
          subCityMap[scId] = {
            subCityId: scId,
            subCityName: scName,
            farmerCount: 0,
            dieselLiters: 0,
            benzeneLiters: 0,
            totalLiters: 0,
            kebeles: {},
          };
        }
        subCityMap[scId].farmerCount++;
        subCityMap[scId].totalLiters += liters;
        if (isBenzene) subCityMap[scId].benzeneLiters += liters;
        else subCityMap[scId].dieselLiters += liters;

        if (!subCityMap[scId].kebeles[kbName]) {
          subCityMap[scId].kebeles[kbName] = {
            kebeleName: kbName,
            farmerCount: 0,
            dieselLiters: 0,
            benzeneLiters: 0,
            totalLiters: 0,
          };
        }
        subCityMap[scId].kebeles[kbName].farmerCount++;
        subCityMap[scId].kebeles[kbName].totalLiters += liters;
        if (isBenzene) subCityMap[scId].kebeles[kbName].benzeneLiters += liters;
        else subCityMap[scId].kebeles[kbName].dieselLiters += liters;

        // Station lookup
        const assignedStation =
          item.authorization?.assignments[0]?.fuelStation ||
          scMap.get(scId) || { id: 'unknown', name: 'Assigned Station', code: 'BD-ST-01', location: 'Bahir Dar' };

        const stId = assignedStation.id;
        if (!stationMap[stId]) {
          stationMap[stId] = {
            stationId: stId,
            stationName: assignedStation.name,
            stationCode: assignedStation.code,
            location: assignedStation.location,
            farmerCount: 0,
            dieselLiters: 0,
            benzeneLiters: 0,
            totalLiters: 0,
          };
        }
        stationMap[stId].farmerCount++;
        stationMap[stId].totalLiters += liters;
        if (isBenzene) stationMap[stId].benzeneLiters += liters;
        else stationMap[stId].dieselLiters += liters;
      }

      snapshot = {
        submissionTimestamp: request.submittedAt.toISOString(),
        periodMonth: request.periodMonth,
        periodYear: request.periodYear,
        periodName: `${getMonthName(request.periodMonth)} ${request.periodYear}`,
        title: request.title,
        submittedBy: {
          id: request.submittedBy.id,
          fullName: request.submittedBy.fullName,
          role: request.submittedBy.role,
        },
        summary: {
          totalFarmers: request.totalFarmersCount,
          totalLitersRequested: Number(request.totalLitersRequested),
          totalLitersApproved: Number(request.totalLitersApproved),
          subCityCount: Object.keys(subCityMap).length,
          stationCount: Object.keys(stationMap).length,
        },
        administrativeBreakdown: Object.values(subCityMap).map((sc: any) => ({
          ...sc,
          kebeles: Object.values(sc.kebeles),
        })),
        stationDistribution: Object.values(stationMap),
      };
    }

    res.json({ success: true, request, snapshot });
  } catch (error) {
    console.error('Failed to retrieve request details:', error);
    res.status(500).json({ success: false, message: 'Failed to retrieve request details', error });
  }
};

/**
 * Create and submit a new Monthly Fuel Allocation.
 * Automatically generates title, prevents duplicate submissions for the same period,
 * authoritatively calculates volumes, and persists an immutable administrative & station snapshot.
 */
export const createFuelRequest = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const data = createFuelRequestSchema.parse(req.body);

    const monthName = getMonthName(data.periodMonth);
    const autoTitle = `${monthName} ${data.periodYear} Fuel Requirement`;
    const title = data.title && data.title.trim().length >= 3 ? data.title.trim() : autoTitle;

    let farmerIds: string[] = [];
    if (data.items && data.items.length > 0) {
      farmerIds = Array.from(new Set(data.items.map((it) => it.farmerId.split('__')[0])));
    } else {
      // Automatic Farmer Inclusion: find all eligible active farmers
      const eligibleFarmers = await prisma.farmer.findMany({
        where: {
          eligibilityStatus: 'ELIGIBLE',
          isActive: true,
        },
        select: { id: true },
      });
      farmerIds = eligibleFarmers.map((f) => f.id);

      // Farmers on a submitted or approved request stay out. A returned month can be sent again.
      const existingReqs = await prisma.fuelRequest.findMany({
        where: {
          periodMonth: data.periodMonth,
          periodYear: data.periodYear,
          status: { in: LOCKING_REQUEST_STATUSES },
        },
        select: {
          items: { select: { farmerId: true } },
        },
      });
      const alreadySubmitted = new Set<string>();
      existingReqs.forEach((r) => r.items.forEach((it) => alreadySubmitted.add(it.farmerId)));
      farmerIds = farmerIds.filter((id) => !alreadySubmitted.has(id));

      if (farmerIds.length === 0) {
        res.status(400).json({
          success: false,
          code: 'ALL_FARMERS_ALREADY_SUBMITTED',
          message: `All eligible farmers are already included in an active allocation for period ${data.periodMonth}/${data.periodYear}.`,
        });
        return;
      }
    }

    // 1. Prevent duplicate submissions: check if any farmer is already submitted in active request for this period
    const duplicateItems = await prisma.fuelRequestItem.findMany({
      where: {
        farmerId: { in: farmerIds },
        fuelRequest: {
          periodMonth: data.periodMonth,
          periodYear: data.periodYear,
          status: { in: LOCKING_REQUEST_STATUSES },
        },
      },
      include: {
        farmer: { select: { fullName: true, farmerCode: true } },
        fuelRequest: { select: { requestNumber: true, status: true, title: true } },
      },
    });

    if (duplicateItems.length > 0) {
      const dupDescriptions = duplicateItems.map(
        (d) => `${d.farmer.fullName} (${d.farmer.farmerCode}) in ${d.fuelRequest.requestNumber} [${d.fuelRequest.status}]`
      );
      res.status(400).json({
        success: false,
        code: 'DUPLICATE_FARMER_ALLOCATION',
        message: `Duplicate submission rejected: ${duplicateItems.length} farmer(s) are already included in an active allocation for period ${data.periodMonth}/${data.periodYear}: ${dupDescriptions.join(', ')}`,
      });
      return;
    }

    // 2. Fetch fuel types and active station mappings
    const [fuelTypes, subCityAssignments] = await Promise.all([
      prisma.fuelType.findMany({ where: { isActive: true } }),
      prisma.stationSubCityAssignment.findMany({
        where: { status: 'ACTIVE' },
        include: { fuelStation: true },
      }),
    ]);

    const subCityStationMap = new Map<string, any>();
    [...subCityAssignments]
      .sort((a, b) => new Date(b.assignedAt).getTime() - new Date(a.assignedAt).getTime())
      .forEach((sc) => {
        if (!subCityStationMap.has(sc.subCityId)) subCityStationMap.set(sc.subCityId, sc.fuelStation);
      });

    // 3. Fetch selected farmers authoritatively with all profile data
    const farmers = await prisma.farmer.findMany({
      where: {
        id: { in: farmerIds },
        eligibilityStatus: 'ELIGIBLE',
      },
      include: {
        kebele: { include: { subCity: true } },
        subCity: true,
        irrigationProfile: true,
        allocations: {
          orderBy: [{ year: 'desc' }, { month: 'desc' }],
          take: 1,
        },
        authorizations: {
          include: {
            assignments: {
              include: { fuelStation: true },
            },
          },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    });

    if (farmers.length === 0) {
      res.status(400).json({
        success: false,
        message: 'No eligible farmers found matching the provided selection.',
      });
      return;
    }

    // 4. Calculate authoritative volumes and build hierarchical & station snapshot
    let totalLiters = 0;
    let dieselLiters = 0;
    let benzeneLiters = 0;

    const subCityBreakdown: Record<string, any> = {};
    const stationDistribution: Record<string, any> = {};
    const itemsToCreate: Array<{ farmerId: string; fuelTypeId: string; requestedLiters: number; remarks?: string }> = [];
    const farmerRosterSnapshot: any[] = [];

    const remarksMap = new Map<string, string>();
    if (data.items) {
      data.items.forEach((it) => {
        if (it.remarks) remarksMap.set(it.farmerId, it.remarks);
      });
    }

    const excludedFarmers: Array<{ fullName: string; farmerCode: string; reason: string }> = [];

    for (const f of farmers) {
      const plan = planFarmerFuel(f, fuelTypes);
      const station = stationForSubCity(f.subCityId || f.kebele?.subCityId, subCityStationMap);
      if (plan.blockReason) {
        excludedFarmers.push({ fullName: f.fullName, farmerCode: f.farmerCode, reason: plan.blockReason });
        continue;
      }
      const isBoth = plan.lines.length === 2;
      const quota = isBoth ? plan.lines.reduce((sum, line) => sum + line.liters, 0) : plan.lines[0].liters;

      const scId = f.subCityId || f.kebele?.subCityId || 'SC-DEFAULT';
      const scName = f.subCity?.name || f.kebele?.subCity?.name || 'Default Sub-City';
      const scAmharic = f.subCity?.nameAmharic || f.kebele?.subCity?.nameAmharic || null;
      const kbId = f.kebeleId || 'KB-DEFAULT';
      const kbName = f.kebele?.name || 'Default Kebele';
      const stId = station ? station.id : 'UNASSIGNED';

      if (!subCityBreakdown[scId]) {
        subCityBreakdown[scId] = {
          subCityId: scId,
          subCityName: scName,
          subCityNameAmharic: scAmharic,
          farmerCount: 0,
          dieselLiters: 0,
          benzeneLiters: 0,
          totalLiters: 0,
          kebeles: {},
        };
      }
      if (!subCityBreakdown[scId].kebeles[kbId]) {
        subCityBreakdown[scId].kebeles[kbId] = {
          kebeleId: kbId,
          kebeleName: kbName,
          farmerCount: 0,
          dieselLiters: 0,
          benzeneLiters: 0,
          totalLiters: 0,
        };
      }
      if (!stationDistribution[stId]) {
        stationDistribution[stId] = {
          stationId: stId,
          stationName: station ? station.name : 'Unassigned Station',
          stationCode: station ? station.code : 'N/A',
          location: station ? station.location : 'Bahir Dar',
          farmerCount: 0,
          dieselLiters: 0,
          benzeneLiters: 0,
          totalLiters: 0,
        };
      }

      if (isBoth) {
        const dieselLine = plan.lines.find((line) => line.label === 'Diesel')!;
        const benzeneLine = plan.lines.find((line) => line.label === 'Benzene')!;
        const dQuota = dieselLine.liters;
        const bQuota = benzeneLine.liters;
        const bothTotal = dQuota + bQuota;

        totalLiters += bothTotal;
        dieselLiters += dQuota;
        benzeneLiters += bQuota;

        itemsToCreate.push({
          farmerId: f.id,
          fuelTypeId: dieselLine.fuelType.id,
          requestedLiters: dQuota,
          remarks: remarksMap.get(`${f.id}__diesel`) || remarksMap.get(f.id) || 'Diesel allocation',
        });

        itemsToCreate.push({
          farmerId: f.id,
          fuelTypeId: benzeneLine.fuelType.id,
          requestedLiters: bQuota,
          remarks: remarksMap.get(`${f.id}__benzene`) || remarksMap.get(f.id) || 'Benzene allocation',
        });

        subCityBreakdown[scId].farmerCount++;
        subCityBreakdown[scId].totalLiters += bothTotal;
        subCityBreakdown[scId].dieselLiters += dQuota;
        subCityBreakdown[scId].benzeneLiters += bQuota;

        subCityBreakdown[scId].kebeles[kbId].farmerCount++;
        subCityBreakdown[scId].kebeles[kbId].totalLiters += bothTotal;
        subCityBreakdown[scId].kebeles[kbId].dieselLiters += dQuota;
        subCityBreakdown[scId].kebeles[kbId].benzeneLiters += bQuota;

        stationDistribution[stId].farmerCount++;
        stationDistribution[stId].totalLiters += bothTotal;
        stationDistribution[stId].dieselLiters += dQuota;
        stationDistribution[stId].benzeneLiters += bQuota;

        farmerRosterSnapshot.push({
          farmerId: f.id,
          farmerCode: f.farmerCode,
          fullName: f.fullName,
          subCity: scName,
          kebele: kbName,
          crop: f.irrigationProfile?.primaryCrops || 'Irrigated Vegetables',
          farmSizeHa: Number(f.irrigationProfile?.landSizeHectares || 1.0),
          fuelType: 'Both (Diesel & Benzene)',
          quotaLiters: bothTotal,
          dieselLiters: dQuota,
          benzeneLiters: bQuota,
          assignedStation: station ? { id: station.id, code: station.code, name: station.name } : null,
        });
      } else {
        const fuelType = plan.lines[0].fuelType;
        const isBenzene = fuelType.name.toLowerCase().includes('benz');

        totalLiters += quota;
        if (isBenzene) {
          benzeneLiters += quota;
        } else {
          dieselLiters += quota;
        }

        itemsToCreate.push({
          farmerId: f.id,
          fuelTypeId: fuelType.id,
          requestedLiters: quota,
          remarks: remarksMap.get(f.id) || undefined,
        });

        subCityBreakdown[scId].farmerCount++;
        subCityBreakdown[scId].totalLiters += quota;
        if (isBenzene) subCityBreakdown[scId].benzeneLiters += quota;
        else subCityBreakdown[scId].dieselLiters += quota;

        subCityBreakdown[scId].kebeles[kbId].farmerCount++;
        subCityBreakdown[scId].kebeles[kbId].totalLiters += quota;
        if (isBenzene) subCityBreakdown[scId].kebeles[kbId].benzeneLiters += quota;
        else subCityBreakdown[scId].kebeles[kbId].dieselLiters += quota;

        stationDistribution[stId].farmerCount++;
        stationDistribution[stId].totalLiters += quota;
        if (isBenzene) stationDistribution[stId].benzeneLiters += quota;
        else stationDistribution[stId].dieselLiters += quota;

        farmerRosterSnapshot.push({
          farmerId: f.id,
          farmerCode: f.farmerCode,
          fullName: f.fullName,
          subCity: scName,
          kebele: kbName,
          crop: f.irrigationProfile?.primaryCrops || 'Irrigated Vegetables',
          farmSizeHa: Number(f.irrigationProfile?.landSizeHectares || 1.0),
          fuelType: fuelType.name,
          quotaLiters: quota,
          assignedStation: station ? { id: station.id, code: station.code, name: station.name } : null,
        });
      }
    }

    if (itemsToCreate.length === 0) {
      res.status(400).json({
        success: false,
        code: 'NO_READY_FARMERS',
        message: excludedFarmers.length
          ? `No farmer can be submitted. ${excludedFarmers.slice(0, 5).map((farmer) => `${farmer.fullName}: ${farmer.reason}`).join(' ')}`
          : 'No eligible farmers are ready for this month.',
        excludedFarmers,
      });
      return;
    }

    const includedFarmerCount = new Set(itemsToCreate.map((item) => item.farmerId)).size;
    const returnedRequest = await prisma.fuelRequest.findFirst({
      where: {
        periodMonth: data.periodMonth,
        periodYear: data.periodYear,
        status: RequestStatus.RETURNED,
      },
      orderBy: { submittedAt: 'desc' },
    });
    const count = await prisma.fuelRequest.count();
    const requestNumber = returnedRequest
      ? returnedRequest.requestNumber
      : `TR-${data.periodYear}-${(count + 42).toString().padStart(3, '0')}`;

    // Complete snapshot document
    const snapshotDocument = {
      submissionTimestamp: new Date().toISOString(),
      periodMonth: data.periodMonth,
      periodYear: data.periodYear,
      periodName: `${monthName} ${data.periodYear}`,
      title,
      submittedBy: {
        id: req.user!.userId,
        fullName: req.user!.fullName || 'Agriculture Officer',
        role: req.user!.role,
      },
      summary: {
        totalFarmers: includedFarmerCount,
        totalLitersRequested: totalLiters,
        dieselLitersRequested: dieselLiters,
        benzeneLitersRequested: benzeneLiters,
        subCityCount: Object.keys(subCityBreakdown).length,
        stationCount: Object.keys(stationDistribution).length,
      },
      administrativeBreakdown: Object.values(subCityBreakdown).map((sc: any) => ({
        ...sc,
        kebeles: Object.values(sc.kebeles),
      })),
      stationDistribution: Object.values(stationDistribution),
      farmerRoster: farmerRosterSnapshot,
    };

    const newRequest = await prisma.$transaction(async (tx) => {
      const reqRecord = returnedRequest
        ? await tx.fuelRequest.update({
            where: { id: returnedRequest.id },
            data: {
              title,
              totalFarmersCount: includedFarmerCount,
              totalLitersRequested: totalLiters,
              totalLitersApproved: 0,
              status: RequestStatus.SUBMITTED,
              submittedAt: new Date(),
              reviewRemarks: null,
            },
          })
        : await tx.fuelRequest.create({
            data: {
              requestNumber,
              periodMonth: data.periodMonth,
              periodYear: data.periodYear,
              title,
              totalFarmersCount: includedFarmerCount,
              totalLitersRequested: totalLiters,
              totalLitersApproved: 0,
              status: RequestStatus.SUBMITTED,
              submittedById: req.user!.userId,
              submittedAt: new Date(),
            },
          });

      if (returnedRequest) {
        await tx.fuelRequestItem.deleteMany({ where: { fuelRequestId: returnedRequest.id } });
      }

      await tx.fuelRequestItem.createMany({
        data: itemsToCreate.map((it) => ({
          fuelRequestId: reqRecord.id,
          farmerId: it.farmerId,
          fuelTypeId: it.fuelTypeId,
          requestedLiters: it.requestedLiters,
          approvedLiters: 0,
          remarks: it.remarks || null,
        })),
      });

      // Record initial history event with complete immutable snapshot
      await tx.fuelRequestHistory.create({
        data: {
          fuelRequestId: reqRecord.id,
          action: returnedRequest ? 'RESUBMITTED' : 'SUBMITTED',
          fromStatus: returnedRequest ? RequestStatus.RETURNED : null,
          toStatus: RequestStatus.SUBMITTED,
          actorId: req.user!.userId,
          feedback: `${returnedRequest ? 'Resubmitted' : 'Submitted'} ${monthName} ${data.periodYear} (${includedFarmerCount} farmers, ${totalLiters.toLocaleString()} L: ${dieselLiters.toLocaleString()} L Diesel, ${benzeneLiters.toLocaleString()} L Benzene).`,
          snapshotData: JSON.stringify(snapshotDocument),
        },
      });

      return reqRecord;
    }, { maxWait: 10000, timeout: 30000 });

    await logAudit({
      userId: req.user?.userId,
      action: 'SUBMIT_FUEL_REQUEST',
      entityType: 'FuelRequest',
      entityId: newRequest.id,
      details: { requestNumber, totalFarmers: includedFarmerCount, totalLiters, dieselLiters, benzeneLiters, excludedFarmers: excludedFarmers.length },
      ipAddress: req.ip,
    });

    res.status(201).json({
      success: true,
      message: `Monthly fuel allocation ${requestNumber} (${title}) submitted successfully.`,
      request: newRequest,
      snapshot: snapshotDocument,
    });
  } catch (error: any) {
    if (error.name === 'ZodError') {
      res.status(400).json({ success: false, message: error.errors[0]?.message || 'Invalid request input' });
      return;
    }
    console.error('Failed to create fuel request:', error);
    res.status(500).json({ success: false, message: 'Failed to create fuel request', error });
  }
};

/**
 * Review a fuel request (Agriculture Office Review).
 * Decisions: APPROVED, RETURNED (for correction), REJECTED, UNDER_REVIEW.
 * Mandatory feedback required for RETURNED and REJECTED.
 */
export const reviewFuelRequest = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const data = reviewFuelRequestSchema.parse(req.body);
    const feedback = (data.reviewRemarks || data.feedback || '').trim();

    const request = await prisma.fuelRequest.findUnique({
      where: { id },
      include: { items: true },
    });

    if (!request) {
      res.status(404).json({ success: false, message: 'Fuel request not found' });
      return;
    }

    // Protect against invalid status transitions
    if (request.status === RequestStatus.APPROVED) {
      res.status(400).json({
        success: false,
        message: 'Cannot review request that has already been officially approved.',
      });
      return;
    }

    if (request.status === RequestStatus.REJECTED && data.status !== RequestStatus.UNDER_REVIEW) {
      res.status(400).json({
        success: false,
        message: 'Cannot re-review request that has been rejected without reopening.',
      });
      return;
    }

    const previousStatus = request.status;
    const targetStatus = data.status as RequestStatus;

    let actionLabel = 'REVIEWED';
    if (targetStatus === RequestStatus.RETURNED) {
      actionLabel = 'RETURNED_FOR_CORRECTION';
    } else if (targetStatus === RequestStatus.REJECTED) {
      actionLabel = 'REJECTED';
    } else if (targetStatus === RequestStatus.UNDER_REVIEW) {
      actionLabel = 'PLACED_UNDER_REVIEW';
    } else if (targetStatus === RequestStatus.APPROVED) {
      actionLabel = 'OFFICIALLY_APPROVED';
    }

    const updated = await prisma.$transaction(async (tx) => {
      // Optional item level decisions
      if (data.itemDecisions && data.itemDecisions.length > 0) {
        for (const itemDec of data.itemDecisions) {
          await tx.fuelRequestItem.update({
            where: { id: itemDec.itemId },
            data: {
              approvedLiters: itemDec.approvedLiters,
              itemStatus: itemDec.itemStatus as ItemStatus,
              remarks: itemDec.remarks,
            },
          });
        }
      }

      // Update FuelRequest status and reviewer metadata
      const updatedReq = await tx.fuelRequest.update({
        where: { id },
        data: {
          status: targetStatus,
          reviewedById: req.user!.userId,
          reviewedAt: new Date(),
          reviewRemarks: feedback || null,
        },
        include: {
          items: true,
          submittedBy: { select: { id: true, fullName: true, username: true } },
          reviewedBy: { select: { id: true, fullName: true, username: true } },
        },
      });

      // Append immutable history entry
      await tx.fuelRequestHistory.create({
        data: {
          fuelRequestId: id,
          action: actionLabel,
          fromStatus: previousStatus,
          toStatus: targetStatus,
          actorId: req.user!.userId,
          feedback: feedback || `Status transitioned to ${targetStatus}`,
          snapshotData: JSON.stringify({
            decision: targetStatus,
            totalFarmers: request.totalFarmersCount,
            totalLitersRequested: Number(request.totalLitersRequested),
          }),
        },
      });

      return updatedReq;
    });

    await logAudit({
      userId: req.user?.userId,
      action: `REVIEW_REQUEST_${targetStatus}`,
      entityType: 'FuelRequest',
      entityId: id,
      details: {
        fromStatus: previousStatus,
        toStatus: targetStatus,
        feedback,
      },
      ipAddress: req.ip,
    });

    res.json({
      success: true,
      message: `Request ${request.requestNumber} review completed (${targetStatus}).`,
      request: updated,
    });
  } catch (error: any) {
    if (error.name === 'ZodError') {
      res.status(400).json({ success: false, message: error.errors[0]?.message || 'Invalid review input' });
      return;
    }
    console.error('Failed to review fuel request:', error);
    res.status(500).json({ success: false, message: 'Failed to process request review', error });
  }
};

/**
 * Edit permitted information on a request that has been RETURNED for correction.
 */
export const updateFuelRequest = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const data = updateFuelRequestSchema.parse(req.body);

    const request = await prisma.fuelRequest.findUnique({
      where: { id },
      include: { items: true },
    });

    if (!request) {
      res.status(404).json({ success: false, message: 'Fuel request not found' });
      return;
    }

    if (request.status !== RequestStatus.RETURNED && request.status !== RequestStatus.DRAFT) {
      res.status(400).json({
        success: false,
        message: `Cannot edit request with status '${request.status}'. Only requests returned for correction or drafts can be modified.`,
      });
      return;
    }

    // Submitter or Agriculture authority check
    if (request.submittedById !== req.user!.userId && req.user!.role !== 'AGRICULTURE_OFFICE') {
      res.status(403).json({
        success: false,
        message: 'Security Violation: You are not authorized to modify this request.',
      });
      return;
    }

    const updated = await prisma.$transaction(async (tx) => {
      let totalLiters = Number(request.totalLitersRequested);
      let totalFarmers = request.totalFarmersCount;

      if (data.items && data.items.length > 0) {
        // Replace items with corrected list
        await tx.fuelRequestItem.deleteMany({ where: { fuelRequestId: id } });
        await tx.fuelRequestItem.createMany({
          data: data.items.map((it) => ({
            fuelRequestId: id,
            farmerId: it.farmerId,
            fuelTypeId: it.fuelTypeId,
            requestedLiters: it.requestedLiters,
            approvedLiters: 0,
            remarks: it.remarks || null,
          })),
        });

        totalLiters = data.items.reduce((sum, item) => sum + item.requestedLiters, 0);
        totalFarmers = data.items.length;
      }

      const updatedReq = await tx.fuelRequest.update({
        where: { id },
        data: {
          title: data.title || request.title,
          periodMonth: data.periodMonth || request.periodMonth,
          periodYear: data.periodYear || request.periodYear,
          totalFarmersCount: totalFarmers,
          totalLitersRequested: totalLiters,
        },
        include: { items: true },
      });

      await tx.fuelRequestHistory.create({
        data: {
          fuelRequestId: id,
          action: 'CORRECTED',
          fromStatus: request.status,
          toStatus: request.status,
          actorId: req.user!.userId,
          feedback: 'Request items/details updated following feedback.',
          snapshotData: JSON.stringify({
            farmerCount: totalFarmers,
            totalLitersRequested: totalLiters,
          }),
        },
      });

      return updatedReq;
    });

    await logAudit({
      userId: req.user?.userId,
      action: 'UPDATE_RETURNED_REQUEST',
      entityType: 'FuelRequest',
      entityId: id,
      details: { title: data.title },
      ipAddress: req.ip,
    });

    res.json({
      success: true,
      message: `Request ${request.requestNumber} updated successfully.`,
      request: updated,
    });
  } catch (error: any) {
    if (error.name === 'ZodError') {
      res.status(400).json({ success: false, message: error.errors[0]?.message || 'Invalid input' });
      return;
    }
    console.error('Failed to update request:', error);
    res.status(500).json({ success: false, message: 'Failed to update request', error });
  }
};

/**
 * Resubmit a corrected request that was RETURNED by Agriculture/Trade review.
 * Transitions status: RETURNED -> SUBMITTED.
 * Preserves review history, updates timestamp, records resubmission history.
 * DOES NOT create fuel authorizations.
 */
export const resubmitFuelRequest = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const data = resubmitFuelRequestSchema.parse(req.body);

    const request = await prisma.fuelRequest.findUnique({
      where: { id },
      include: { items: true },
    });

    if (!request) {
      res.status(404).json({ success: false, message: 'Fuel request not found' });
      return;
    }

    if (request.status !== RequestStatus.RETURNED) {
      res.status(400).json({
        success: false,
        message: `Cannot resubmit request with status '${request.status}'. Only requests with status 'RETURNED' can be resubmitted.`,
      });
      return;
    }

    // Submitter or Agriculture authority check
    if (request.submittedById !== req.user!.userId && req.user!.role !== 'AGRICULTURE_OFFICE') {
      res.status(403).json({
        success: false,
        message: 'Security Violation: You are not authorized to resubmit this request.',
      });
      return;
    }

    const previousFeedback = request.reviewRemarks;

    const resubmitted = await prisma.$transaction(async (tx) => {
      let totalLiters = Number(request.totalLitersRequested);
      let totalFarmers = request.totalFarmersCount;

      // If new item corrections provided directly during resubmission
      if (data.items && data.items.length > 0) {
        await tx.fuelRequestItem.deleteMany({ where: { fuelRequestId: id } });
        await tx.fuelRequestItem.createMany({
          data: data.items.map((it) => ({
            fuelRequestId: id,
            farmerId: it.farmerId,
            fuelTypeId: it.fuelTypeId,
            requestedLiters: it.requestedLiters,
            approvedLiters: 0,
            remarks: it.remarks || null,
          })),
        });

        totalLiters = data.items.reduce((sum, item) => sum + item.requestedLiters, 0);
        totalFarmers = data.items.length;
      }

      // Transition status back to SUBMITTED
      const updatedReq = await tx.fuelRequest.update({
        where: { id },
        data: {
          status: RequestStatus.SUBMITTED,
          title: data.title || request.title,
          totalFarmersCount: totalFarmers,
          totalLitersRequested: totalLiters,
          submittedAt: new Date(),
        },
        include: {
          items: {
            include: { farmer: true, fuelType: true },
          },
          submittedBy: { select: { id: true, fullName: true, username: true } },
          reviewedBy: { select: { id: true, fullName: true, username: true } },
        },
      });

      // Record resubmission in immutable history table
      await tx.fuelRequestHistory.create({
        data: {
          fuelRequestId: id,
          action: 'RESUBMITTED',
          fromStatus: RequestStatus.RETURNED,
          toStatus: RequestStatus.SUBMITTED,
          actorId: req.user!.userId,
          feedback: data.resubmissionNotes
            ? `Corrected and resubmitted: ${data.resubmissionNotes}`
            : 'Corrected and resubmitted following review feedback.',
          snapshotData: JSON.stringify({
            farmerCount: totalFarmers,
            totalLitersRequested: totalLiters,
            priorFeedback: previousFeedback,
          }),
        },
      });

      return updatedReq;
    });

    await logAudit({
      userId: req.user?.userId,
      action: 'RESUBMIT_FUEL_REQUEST',
      entityType: 'FuelRequest',
      entityId: id,
      details: {
        previousFeedback,
        resubmissionNotes: data.resubmissionNotes || null,
      },
      ipAddress: req.ip,
    });

    res.json({
      success: true,
      message: `Request ${request.requestNumber} resubmitted for official review successfully.`,
      request: resubmitted,
    });
  } catch (error: any) {
    if (error.name === 'ZodError') {
      res.status(400).json({ success: false, message: error.errors[0]?.message || 'Invalid input' });
      return;
    }
    console.error('Failed to resubmit request:', error);
    res.status(500).json({ success: false, message: 'Failed to resubmit fuel request', error });
  }
};
