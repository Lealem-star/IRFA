import { Response } from 'express';
import path from 'path';
import fs from 'fs';
import prisma from '../config/db.js';
import { AuthenticatedRequest } from '../types/auth.js';
import { createFarmerSchema, updateFarmerSchema, normalizeEthiopianPhone } from '../validators/farmer.validator.js';
import { logAudit } from '../middleware/audit.js';
import { EligibilityStatus, CardStatus, WaterSource, TransactionStatus, AuthStatus } from '@prisma/client';
import { currentEthiopian, ethiopianMonthBounds } from '../utils/ethiopianCalendar.js';
import { kebeleBelongsToSubCity } from '../utils/workflowGuards.js';
import crypto from 'crypto';

class FarmerLocationValidationError extends Error {
  constructor(
    readonly code: 'INVALID_KEBELE' | 'SUB_CITY_MISMATCH',
    message: string
  ) {
    super(message);
    this.name = 'FarmerLocationValidationError';
  }
}

// Helper to generate next Farmer ID e.g. FR-00130, ensuring no collision
const generateFarmerCode = async (): Promise<string> => {
  let nextNum = (await prisma.farmer.count()) + 125;
  let code = `FR-${nextNum.toString().padStart(5, '0')}`;
  while (await prisma.farmer.findUnique({ where: { farmerCode: code } })) {
    nextNum++;
    code = `FR-${nextNum.toString().padStart(5, '0')}`;
  }
  return code;
};

export type FarmerDistributionStatus = 'ACTIVE_APPROVED' | 'SUSPENDED_REJECTED' | 'OTHERS';

export function classifyFarmerDistributionStatus(params: {
  isActive: boolean;
  eligibilityStatus: EligibilityStatus;
  hasApprovedAuthorization: boolean;
  hasCompletedTransaction: boolean;
}): FarmerDistributionStatus {
  if (
    !params.isActive ||
    params.eligibilityStatus === EligibilityStatus.SUSPENDED ||
    params.eligibilityStatus === EligibilityStatus.INELIGIBLE
  ) {
    return 'SUSPENDED_REJECTED';
  }
  if (
    params.eligibilityStatus === EligibilityStatus.ELIGIBLE &&
    (params.hasApprovedAuthorization || params.hasCompletedTransaction)
  ) {
    return 'ACTIVE_APPROVED';
  }
  return 'OTHERS';
}

export async function fetchFarmersList(
  query: Record<string, any>,
  db: typeof prisma = prisma
) {
  const {
    search,
    kebeleId,
    subCityId,
    eligibilityStatus,
    fuelType,
    distributionStatus,
    page = '1',
    limit = '15',
  } = query;

    const skip = (parseInt(page as string) - 1) * parseInt(limit as string);
    const take = parseInt(limit as string);

    const ethNow = currentEthiopian();
    const monthBounds = ethiopianMonthBounds(ethNow.year, ethNow.month);

    const andConditions: any[] = [];

    if (search) {
      andConditions.push({
        OR: [
          { fullName: { contains: search as string } },
          { farmerCode: { contains: search as string } },
          { phone: { contains: search as string } },
          { nationalId: { contains: search as string } },
          {
            cards: {
              some: {
                OR: [
                  { qrToken: { contains: search as string } },
                  { cardSerialNumber: { contains: search as string } },
                ],
              },
            },
          },
        ],
      });
    }

    if (subCityId) {
      andConditions.push({ subCityId: subCityId as string });
    }

    if (kebeleId) {
      andConditions.push({ kebeleId: kebeleId as string });
    }

    if (eligibilityStatus) {
      andConditions.push({ eligibilityStatus: eligibilityStatus as EligibilityStatus });
    }

    if (fuelType) {
      if (fuelType === 'Both') {
        andConditions.push({ irrigationProfile: { pumpFuelType: 'Both' } });
      } else {
        andConditions.push({
          irrigationProfile: { pumpFuelType: { in: [fuelType as string, 'Both'] } },
        });
      }
    }

    const activeApprovedClause = {
      isActive: true,
      eligibilityStatus: EligibilityStatus.ELIGIBLE,
      OR: [
        { authorizations: { some: { status: { in: [AuthStatus.ACTIVE, AuthStatus.EXHAUSTED] }, fuelRequest: { periodMonth: ethNow.month, periodYear: ethNow.year } } } },
        { transactions: { some: { status: TransactionStatus.COMPLETED, createdAt: { gte: monthBounds.start, lt: monthBounds.nextStart } } } },
      ],
    };

    const suspendedRejectedClause = {
      OR: [
        { isActive: false },
        { eligibilityStatus: { in: [EligibilityStatus.SUSPENDED, EligibilityStatus.INELIGIBLE] } },
      ],
    };

    if (distributionStatus === 'ACTIVE_APPROVED') {
      andConditions.push(activeApprovedClause);
    } else if (distributionStatus === 'SUSPENDED_REJECTED') {
      andConditions.push(suspendedRejectedClause);
    } else if (distributionStatus === 'OTHERS') {
      andConditions.push({
        NOT: {
          OR: [activeApprovedClause, suspendedRejectedClause],
        },
      });
    }

    const where: any = andConditions.length > 0 ? { AND: andConditions } : {};

    const [total, farmers] = await Promise.all([
      db.farmer.count({ where }),
      db.farmer.findMany({
        where,
        skip,
        take,
        include: {
          subCity: true,
          kebele: {
            include: { location: true, subCity: true },
          },
          irrigationProfile: true,
          cards: {
            where: { status: CardStatus.ACTIVE },
            take: 1,
            select: {
              id: true,
              status: true,
              cardSerialNumber: true,
              issuedAt: true,
              expiresAt: true,
            },
          },
          allocations: {
            where: { month: ethNow.month, year: ethNow.year },
            include: { fuelType: true },
          },
          authorizations: {
            where: {
              status: { in: [AuthStatus.ACTIVE, AuthStatus.EXHAUSTED] },
              fuelRequest: { periodMonth: ethNow.month, periodYear: ethNow.year },
            },
            select: { id: true, status: true },
          },
          transactions: {
            where: {
              status: TransactionStatus.COMPLETED,
              createdAt: { gte: monthBounds.start, lt: monthBounds.nextStart },
            },
            select: {
              quantityLiters: true,
              fuelTypeId: true,
              fuelType: { select: { id: true, code: true, name: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const enrichedFarmers = farmers.map((f) => {
      const allocatedLiters = f.allocations.reduce((s, a) => s + Number(a.allocatedLiters), 0);
      const dispensedLiters = f.transactions.reduce((s, t) => s + Number(t.quantityLiters), 0);
      const remainingLiters = Math.max(0, allocatedLiters - dispensedLiters);

      const distStatus = classifyFarmerDistributionStatus({
        isActive: f.isActive,
        eligibilityStatus: f.eligibilityStatus,
        hasApprovedAuthorization: f.authorizations.length > 0,
        hasCompletedTransaction: dispensedLiters > 0,
      });

      const byFuelType = buildFarmerFuelTypeBreakdown({
        allocations: f.allocations,
        completedTransactions: f.transactions,
      });

      return {
        ...f,
        distributionStatus: distStatus,
        distributionSummary: {
          allocatedLiters,
          dispensedLiters,
          remainingLiters,
          byFuelType,
        },
      };
    });

  return {
    success: true as const,
    data: enrichedFarmers,
    pagination: {
      total,
      page: parseInt(page as string),
      limit: take,
      totalPages: Math.ceil(total / take),
    },
  };
}

export interface FarmerFuelTypeBreakdown {
  fuelTypeId: string;
  fuelTypeCode: string;
  fuelTypeName: string;
  allocatedLiters: number;
  dispensedLiters: number;
  remainingLiters: number;
}

export function buildFarmerFuelTypeBreakdown(params: {
  allocations: Array<{
    fuelTypeId: string;
    allocatedLiters: any;
    fuelType?: { id: string; code: string; name: string } | null;
  }>;
  completedTransactions: Array<{
    fuelTypeId: string;
    quantityLiters: any;
    fuelType?: { id: string; code: string; name: string } | null;
  }>;
}): FarmerFuelTypeBreakdown[] {
  const map = new Map<string, FarmerFuelTypeBreakdown>();

  for (const alloc of params.allocations) {
    const id = alloc.fuelTypeId;
    const cur = map.get(id) || {
      fuelTypeId: id,
      fuelTypeCode: alloc.fuelType?.code || '',
      fuelTypeName: alloc.fuelType?.name || 'Fuel',
      allocatedLiters: 0,
      dispensedLiters: 0,
      remainingLiters: 0,
    };
    cur.allocatedLiters += Number(alloc.allocatedLiters || 0);
    map.set(id, cur);
  }

  for (const tx of params.completedTransactions) {
    const id = tx.fuelTypeId;
    const cur = map.get(id) || {
      fuelTypeId: id,
      fuelTypeCode: tx.fuelType?.code || '',
      fuelTypeName: tx.fuelType?.name || 'Fuel',
      allocatedLiters: 0,
      dispensedLiters: 0,
      remainingLiters: 0,
    };
    cur.dispensedLiters += Number(tx.quantityLiters || 0);
    map.set(id, cur);
  }

  return Array.from(map.values()).map((entry) => ({
    ...entry,
    remainingLiters: Math.max(0, entry.allocatedLiters - entry.dispensedLiters),
  }));
}

export const listFarmers = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const payload = await fetchFarmersList(req.query);
    res.json(payload);
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to retrieve farmers', error });
  }
};

export const getFarmerById = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const farmer = await prisma.farmer.findFirst({
      where: {
        OR: [{ id }, { farmerCode: id }],
      },
      include: {
        subCity: true,
        kebele: {
          include: { location: true, subCity: true },
        },
        irrigationProfile: true,
        cards: {
          orderBy: { createdAt: 'desc' },
        },
        allocations: {
          include: { fuelType: true },
          orderBy: [{ year: 'desc' }, { month: 'desc' }],
        },
        authorizations: {
          include: {
            fuelType: true,
            assignments: {
              include: { fuelStation: true },
            },
          },
          orderBy: { createdAt: 'desc' },
        },
        transactions: {
          include: {
            fuelStation: true,
            fuelType: true,
          },
          orderBy: { transactionDate: 'desc' },
          take: 10,
        },
      },
    });

    if (!farmer) {
      res.status(404).json({ success: false, message: 'Farmer not found' });
      return;
    }

    res.json({ success: true, farmer });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to retrieve farmer details', error });
  }
};

export const createFarmer = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const data = createFarmerSchema.parse(req.body);

    // Verify Kebele exists and strictly belongs to the selected Sub-City
    const kebele = await prisma.kebele.findUnique({
      where: { id: data.kebeleId },
      include: { subCity: true },
    });

    if (!kebele) {
      res.status(400).json({
        success: false,
        code: 'INVALID_KEBELE',
        field: 'kebeleId',
        message: 'Invalid Kebele selected / የተመረጠው ቀበሌ አልተገኘም',
      });
      return;
    }

    if (!kebeleBelongsToSubCity(kebele.subCityId, data.subCityId)) {
      res.status(400).json({
        success: false,
        code: 'SUB_CITY_MISMATCH',
        field: 'kebeleId',
        message: 'Validation Error: Selected Kebele does not belong to the selected Sub-City / የተመረጠው ቀበሌ ከተመረጠው ክፍለ ከተማ ጋር አይዛመድም',
      });
      return;
    }

    // Phone normalization and uniqueness check
    const normalizedPhone = normalizeEthiopianPhone(data.phone);
    const cleanedPhone = data.phone.trim().replace(/[\s\-\(\)\.]/g, '');
    const existingPhone = await prisma.farmer.findFirst({
      where: {
        OR: [
          { phone: normalizedPhone },
          { phone: data.phone.trim() },
          { phone: cleanedPhone },
        ],
      },
    });

    if (existingPhone) {
      res.status(409).json({
        success: false,
        code: 'DUPLICATE_PHONE',
        field: 'phone',
        message: 'A farmer with this phone number is already registered / በዚህ ስልክ ቁጥር የተመዘገበ አርሶ አደር አስቀድሞ አለ',
      });
      return;
    }

    // National ID uniqueness pre-check (if provided)
    if (data.nationalId) {
      const existingNationalId = await prisma.farmer.findFirst({
        where: { nationalId: data.nationalId },
      });

      if (existingNationalId) {
        res.status(409).json({
          success: false,
          code: 'DUPLICATE_NATIONAL_ID',
          field: 'nationalId',
          message: 'A farmer with this National/Kebele ID is already registered / በዚህ መታወቂያ ቁጥር የተመዘገበ አርሶ አደር አስቀድሞ አለ',
        });
        return;
      }
    }

    const normalizedGender =
      data.gender === 'Female' || data.gender === 'FEMALE' || data.gender === 'ሴት' ? 'ሴት' : 'ወንድ';

    const normalizedFuelType =
      data.pumpFuelType === 'Both' || data.pumpFuelType === 'ሁለቱም'
        ? 'Both'
        : data.pumpFuelType === 'Benzene' || data.pumpFuelType === 'ቤንዚል' || data.pumpFuelType === 'ቤንዚን'
        ? 'Benzene'
        : 'Diesel';

    let dieselLiters: number | null = null;
    let benzeneLiters: number | null = null;
    let totalLiters: number = 0;

    if (normalizedFuelType === 'Both') {
      dieselLiters = data.declaredDieselLiters ? Number(data.declaredDieselLiters) : 0;
      benzeneLiters = data.declaredBenzeneLiters ? Number(data.declaredBenzeneLiters) : 0;
      totalLiters = (dieselLiters + benzeneLiters) || Number(data.declaredFuelLiters) || 100;
      if (dieselLiters === 0 && benzeneLiters === 0) {
        dieselLiters = Math.round(totalLiters / 2);
        benzeneLiters = totalLiters - dieselLiters;
      }
    } else if (normalizedFuelType === 'Benzene') {
      benzeneLiters = Number(data.declaredBenzeneLiters || data.declaredFuelLiters || 80);
      totalLiters = benzeneLiters;
    } else {
      dieselLiters = Number(data.declaredDieselLiters || data.declaredFuelLiters || 100);
      totalLiters = dieselLiters;
    }

    const photoUrl = req.file ? `/uploads/farmers/${req.file.filename}` : data.photoUrl || null;
    const farmerCode = await generateFarmerCode();
    const cardSerialNumber = `BD-CARD-${currentEthiopian().year}-${farmerCode.replace('FR-', '')}`;
    const qrToken = `QR-${farmerCode}-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;

    const newFarmer = await prisma.farmer.create({
      data: {
        farmerCode,
        fullName: data.fullName,
        gender: normalizedGender,
        phone: normalizedPhone,
        nationalId: data.nationalId, // Guaranteed null or uppercase string by Zod
        photoUrl,
        subCityId: data.subCityId,
        kebeleId: data.kebeleId,
        declaredFuelLiters: totalLiters,
        declaredDieselLiters: dieselLiters,
        declaredBenzeneLiters: benzeneLiters,
        eligibilityStatus: EligibilityStatus.ELIGIBLE,
        isActive: true,
        irrigationProfile: {
          create: {
            landSizeHectares: data.landSizeHectares,
            waterSource: data.waterSource as WaterSource,
            waterSourceDetail: data.waterSourceDetail || null,
            pumpFuelType: normalizedFuelType,
            pumpHorsepower: data.pumpHorsepower || null,
            pumpModel: data.pumpModel || null,
            primaryCrops: data.primaryCrops,
            declaredFuelLiters: totalLiters,
            declaredDieselLiters: dieselLiters,
            declaredBenzeneLiters: benzeneLiters,
            irrigationSeason: data.irrigationSeason || 'Bega / Dry Season 2026',
          },
        },
        cards: {
          create: {
            cardSerialNumber,
            qrToken,
            status: CardStatus.ACTIVE,
            issuedAt: new Date(),
          },
        },
      },
      include: {
        subCity: true,
        kebele: {
          include: { location: true, subCity: true },
        },
        irrigationProfile: true,
        cards: true,
      },
    });

    await logAudit({
      userId: req.user?.userId,
      action: 'CREATE_FARMER',
      entityType: 'Farmer',
      entityId: newFarmer.id,
      details: { farmerCode, fullName: data.fullName, subCityId: data.subCityId, kebeleId: data.kebeleId },
      ipAddress: req.ip,
    });

    res.status(201).json({
      success: true,
      message: 'Farmer registered successfully',
      farmer: newFarmer,
    });
  } catch (error: any) {
    console.error('Farmer registration error:', error);

    // 1. Zod Validation Errors
    if (error.errors && Array.isArray(error.errors)) {
      const firstError = error.errors[0];
      const field = firstError?.path && firstError.path.length > 0 ? String(firstError.path[0]) : undefined;
      res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        field,
        message: firstError?.message || 'Validation failed / የማረጋገጫ ስህተት',
        errors: error.errors,
      });
      return;
    }

    // 2. Prisma P2002 Unique Constraint Violation
    if (error.code === 'P2002') {
      const target = String(error.meta?.target || '');
      if (target.includes('nationalId') || target.includes('national_id')) {
        res.status(409).json({
          success: false,
          code: 'DUPLICATE_NATIONAL_ID',
          field: 'nationalId',
          message: 'A farmer with this National/Kebele ID is already registered / በዚህ መታወቂያ ቁጥር የተመዘገበ አርሶ አደር አስቀድሞ አለ',
        });
        return;
      }
      if (target.includes('phone')) {
        res.status(409).json({
          success: false,
          code: 'DUPLICATE_PHONE',
          field: 'phone',
          message: 'A farmer with this phone number is already registered / በዚህ ስልክ ቁጥር የተመዘገበ አርሶ አደር አስቀድሞ አለ',
        });
        return;
      }
      if (target.includes('farmerCode') || target.includes('farmer_code')) {
        res.status(409).json({
          success: false,
          code: 'DUPLICATE_FARMER_CODE',
          field: 'farmerCode',
          message: 'Farmer code generation collision occurred, please retry / የአርሶ አደር መለያ ተደራራቢ ሆኗል፣ እባክዎ እንደገና ይሞክሩ',
        });
        return;
      }
      res.status(409).json({
        success: false,
        code: 'DUPLICATE_RECORD',
        message: 'A duplicate record already exists in the system / ተደራራቢ መረጃ አስቀድሞ ተመዝግቧል',
      });
      return;
    }

    // 3. Generic Server Error - sanitize and avoid leaking stack traces or internal drivers
    res.status(500).json({
      success: false,
      code: 'SERVER_ERROR',
      message: 'Failed to register farmer / አርሶ አደሩን መመዝገብ አልተቻለም',
    });
  }
};

export const updateFarmer = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const data = updateFarmerSchema.parse(req.body);

    const existing = await prisma.farmer.findUnique({
      where: { id },
      include: { irrigationProfile: true },
    });

    if (!existing) {
      res.status(404).json({ success: false, message: 'Farmer not found / አርሶ አደሩ አልተገኘም' });
      return;
    }

    // If phone is being updated, validate uniqueness against other farmers
    let normalizedPhone: string | undefined = undefined;
    if (data.phone) {
      normalizedPhone = normalizeEthiopianPhone(data.phone);
      const cleanedPhone = data.phone.trim().replace(/[\s\-\(\)\.]/g, '');
      const existingPhone = await prisma.farmer.findFirst({
        where: {
          id: { not: id },
          OR: [
            { phone: normalizedPhone },
            { phone: data.phone.trim() },
            { phone: cleanedPhone },
          ],
        },
      });

      if (existingPhone) {
        res.status(409).json({
          success: false,
          code: 'DUPLICATE_PHONE',
          field: 'phone',
          message: 'A farmer with this phone number is already registered / በዚህ ስልክ ቁጥር የተመዘገበ አርሶ አደር አስቀድሞ አለ',
        });
        return;
      }
    }

    // If nationalId is being updated and non-null, validate uniqueness against other farmers
    if (data.nationalId) {
      const existingNationalId = await prisma.farmer.findFirst({
        where: {
          id: { not: id },
          nationalId: data.nationalId,
        },
      });

      if (existingNationalId) {
        res.status(409).json({
          success: false,
          code: 'DUPLICATE_NATIONAL_ID',
          field: 'nationalId',
          message: 'A farmer with this National/Kebele ID is already registered / በዚህ መታወቂያ ቁጥር የተመዘገበ አርሶ አደር አስቀድሞ አለ',
        });
        return;
      }
    }

    const updated = await prisma.$transaction(
      async (tx) => {
      // If status changed to suspended, also update card status if needed
      if (data.eligibilityStatus === 'SUSPENDED' && existing.eligibilityStatus !== 'SUSPENDED') {
        await tx.farmerCard.updateMany({
          where: { farmerId: id, status: CardStatus.ACTIVE },
          data: {
            status: CardStatus.DEACTIVATED,
            deactivatedAt: new Date(),
            deactivationReason: data.suspensionReason || 'Farmer suspended by Agriculture Department',
          },
        });
      } else if (data.eligibilityStatus === 'ELIGIBLE' && existing.eligibilityStatus === 'SUSPENDED') {
        await tx.farmerCard.updateMany({
          where: { farmerId: id, status: CardStatus.DEACTIVATED },
          data: {
            status: CardStatus.ACTIVE,
            deactivatedAt: null,
            deactivationReason: null,
          },
        });
      }

      // Validate changed location fields against the Kebele's assigned Sub-City.
      const effectiveKebeleId = data.kebeleId || existing.kebeleId;
      const effectiveSubCityId = data.subCityId || existing.subCityId;

      if (data.kebeleId || data.subCityId) {
        const kb = await tx.kebele.findUnique({ where: { id: effectiveKebeleId } });
        if (!kb) {
          throw new FarmerLocationValidationError('INVALID_KEBELE', 'Selected Kebele was not found.');
        }
        if (!kebeleBelongsToSubCity(kb.subCityId, effectiveSubCityId)) {
          throw new FarmerLocationValidationError(
            'SUB_CITY_MISMATCH',
            'Selected Kebele does not belong to the selected Sub-City.'
          );
        }
      }

      const photoUrl = req.file
        ? `/uploads/farmers/${req.file.filename}`
        : data.photoUrl !== undefined
        ? data.photoUrl
        : existing.photoUrl;

      const normalizedGender = data.gender
        ? data.gender === 'Female' || data.gender === 'FEMALE' || data.gender === 'ሴት'
          ? 'ሴት'
          : 'ወንድ'
        : existing.gender;

      const normalizedFuelType = data.pumpFuelType
        ? data.pumpFuelType === 'Both' || data.pumpFuelType === 'ሁለቱም'
          ? 'Both'
          : data.pumpFuelType === 'Benzene' || data.pumpFuelType === 'ቤንዚል' || data.pumpFuelType === 'ቤንዚን'
          ? 'Benzene'
          : 'Diesel'
        : undefined;

      const effectiveFuelType = normalizedFuelType || existing.irrigationProfile?.pumpFuelType || 'Diesel';
      let updateDieselLiters = data.declaredDieselLiters !== undefined ? (data.declaredDieselLiters ? Number(data.declaredDieselLiters) : null) : existing.declaredDieselLiters;
      let updateBenzeneLiters = data.declaredBenzeneLiters !== undefined ? (data.declaredBenzeneLiters ? Number(data.declaredBenzeneLiters) : null) : existing.declaredBenzeneLiters;
      let updateTotalLiters: any = data.declaredFuelLiters !== undefined ? (data.declaredFuelLiters ? Number(data.declaredFuelLiters) : null) : existing.declaredFuelLiters;

      if (effectiveFuelType === 'Both') {
        if (data.declaredDieselLiters !== undefined || data.declaredBenzeneLiters !== undefined) {
          const d = Number(updateDieselLiters || 0);
          const b = Number(updateBenzeneLiters || 0);
          updateTotalLiters = (d + b) || updateTotalLiters;
        }
      } else if (effectiveFuelType === 'Benzene') {
        if (data.declaredFuelLiters !== undefined || data.declaredBenzeneLiters !== undefined || normalizedFuelType === 'Benzene') {
          updateBenzeneLiters = Number(data.declaredBenzeneLiters || data.declaredFuelLiters || existing.declaredFuelLiters || 0);
          updateDieselLiters = null;
          updateTotalLiters = updateBenzeneLiters;
        }
      } else if (effectiveFuelType === 'Diesel') {
        if (data.declaredFuelLiters !== undefined || data.declaredDieselLiters !== undefined || normalizedFuelType === 'Diesel') {
          updateDieselLiters = Number(data.declaredDieselLiters || data.declaredFuelLiters || existing.declaredFuelLiters || 0);
          updateBenzeneLiters = null;
          updateTotalLiters = updateDieselLiters;
        }
      }

      return tx.farmer.update({
        where: { id },
        data: {
          fullName: data.fullName,
          gender: normalizedGender,
          phone: normalizedPhone !== undefined ? normalizedPhone : existing.phone,
          nationalId: data.nationalId !== undefined ? data.nationalId : existing.nationalId,
          photoUrl,
          subCityId: data.subCityId || existing.subCityId,
          kebeleId: data.kebeleId || existing.kebeleId,
          declaredFuelLiters: updateTotalLiters !== undefined ? updateTotalLiters : existing.declaredFuelLiters,
          declaredDieselLiters: updateDieselLiters,
          declaredBenzeneLiters: updateBenzeneLiters,
          eligibilityStatus: data.eligibilityStatus as EligibilityStatus,
          isActive: data.isActive !== undefined ? data.isActive : existing.isActive,
          suspensionReason: data.suspensionReason,
          irrigationProfile: {
            upsert: {
              create: {
                landSizeHectares: data.landSizeHectares || 1.0,
                waterSource: (data.waterSource as WaterSource) || WaterSource.LAKE_TANA,
                waterSourceDetail: data.waterSourceDetail,
                pumpFuelType: normalizedFuelType || 'Diesel',
                pumpHorsepower: data.pumpHorsepower,
                pumpModel: data.pumpModel,
                primaryCrops: data.primaryCrops,
                declaredFuelLiters: updateTotalLiters !== undefined ? updateTotalLiters : existing.declaredFuelLiters,
                declaredDieselLiters: updateDieselLiters,
                declaredBenzeneLiters: updateBenzeneLiters,
                irrigationSeason: data.irrigationSeason,
              },
              update: {
                landSizeHectares: data.landSizeHectares,
                waterSource: data.waterSource as WaterSource,
                waterSourceDetail: data.waterSourceDetail,
                pumpFuelType: normalizedFuelType,
                pumpHorsepower: data.pumpHorsepower,
                pumpModel: data.pumpModel,
                primaryCrops: data.primaryCrops,
                declaredFuelLiters: updateTotalLiters !== undefined ? updateTotalLiters : existing.declaredFuelLiters,
                declaredDieselLiters: updateDieselLiters,
                declaredBenzeneLiters: updateBenzeneLiters,
                irrigationSeason: data.irrigationSeason,
              },
            },
          },
        },
        include: {
          subCity: true,
          kebele: {
            include: { location: true, subCity: true },
          },
          irrigationProfile: true,
          cards: true,
        },
      });
    }, { maxWait: 10000, timeout: 20000 });

    await logAudit({
      userId: req.user?.userId,
      action: 'UPDATE_FARMER',
      entityType: 'Farmer',
      entityId: id,
      details: { changes: data },
      ipAddress: req.ip,
    });

    res.json({
      success: true,
      message: 'Farmer profile updated successfully',
      farmer: updated,
    });
  } catch (error: any) {
    console.error('Farmer update error:', error);

    if (error instanceof FarmerLocationValidationError) {
      res.status(400).json({
        success: false,
        code: error.code,
        field: 'kebeleId',
        message: error.message,
      });
      return;
    }

    // 1. Zod Validation Errors
    if (error.errors && Array.isArray(error.errors)) {
      const firstError = error.errors[0];
      const field = firstError?.path && firstError.path.length > 0 ? String(firstError.path[0]) : undefined;
      res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        field,
        message: firstError?.message || 'Validation failed / የማረጋገጫ ስህተት',
        errors: error.errors,
      });
      return;
    }

    // 2. Prisma P2002 Unique Constraint Violation
    if (error.code === 'P2002') {
      const target = String(error.meta?.target || '');
      if (target.includes('nationalId') || target.includes('national_id')) {
        res.status(409).json({
          success: false,
          code: 'DUPLICATE_NATIONAL_ID',
          field: 'nationalId',
          message: 'A farmer with this National/Kebele ID is already registered / በዚህ መታወቂያ ቁጥር የተመዘገበ አርሶ አደር አስቀድሞ አለ',
        });
        return;
      }
      if (target.includes('phone')) {
        res.status(409).json({
          success: false,
          code: 'DUPLICATE_PHONE',
          field: 'phone',
          message: 'A farmer with this phone number is already registered / በዚህ ስልክ ቁጥር የተመዘገበ አርሶ አደር አስቀድሞ አለ',
        });
        return;
      }
      res.status(409).json({
        success: false,
        code: 'DUPLICATE_RECORD',
        message: 'A duplicate record already exists in the system / ተደራራቢ መረጃ አስቀድሞ ተመዝግቧል',
      });
      return;
    }

    res.status(500).json({
      success: false,
      code: 'SERVER_ERROR',
      message: error.message || 'Failed to update farmer profile / የአርሶ አደር መረጃ ማዘመን አልተቻለም',
    });
  }
};

export const issueOrRegenerateCard = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { farmerId } = req.params;
    const { reason = 'New or replacement card' } = req.body;

    const farmer = await prisma.farmer.findUnique({
      where: { id: farmerId },
    });

    if (!farmer) {
      res.status(404).json({ success: false, message: 'Farmer not found' });
      return;
    }

    if (farmer.eligibilityStatus !== EligibilityStatus.ELIGIBLE) {
      res.status(400).json({
        success: false,
        message: `Cannot issue card: Farmer status is ${farmer.eligibilityStatus}. Must be ELIGIBLE.`,
      });
      return;
    }

    // Deactivate prior active cards
    await prisma.farmerCard.updateMany({
      where: { farmerId, status: CardStatus.ACTIVE },
      data: {
        status: CardStatus.DEACTIVATED,
        deactivatedAt: new Date(),
        deactivationReason: 'Replaced with newly issued card',
      },
    });

    const cardSerialNumber = `BD-CARD-${currentEthiopian().year}-${farmer.farmerCode.replace('FR-', '')}-${Date.now().toString().slice(-4)}`;
    const qrToken = `QR-${farmer.farmerCode}-${crypto.randomBytes(8).toString('hex').toUpperCase()}`;

    const newCard = await prisma.farmerCard.create({
      data: {
        farmerId,
        cardSerialNumber,
        qrToken,
        status: CardStatus.ACTIVE,
        issuedAt: new Date(),
        expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), // 1 year validity
      },
    });

    await logAudit({
      userId: req.user?.userId,
      action: 'ISSUE_FARMER_CARD',
      entityType: 'FarmerCard',
      entityId: newCard.id,
      details: { farmerId, serial: cardSerialNumber, reason },
      ipAddress: req.ip,
    });

    res.json({
      success: true,
      message: 'Farmer QR card generated successfully',
      card: newCard,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to generate card', error });
  }
};

export const updateFarmerCardStatus = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { farmerId } = req.params;
    const { status, reason, cardId } = req.body as {
      status?: CardStatus;
      reason?: string;
      cardId?: string;
    };

    if (!status || !([CardStatus.ACTIVE, CardStatus.LOST, CardStatus.DEACTIVATED] as CardStatus[]).includes(status)) {
      res.status(400).json({
        success: false,
        message: 'Invalid card status. Allowed values: ACTIVE, LOST, DEACTIVATED.',
      });
      return;
    }

    const farmer = await prisma.farmer.findUnique({
      where: { id: farmerId },
      include: { cards: { orderBy: { createdAt: 'desc' } } },
    });

    if (!farmer) {
      res.status(404).json({ success: false, message: 'Farmer not found' });
      return;
    }

    const targetCard = cardId
      ? farmer.cards.find((c) => c.id === cardId)
      : farmer.cards.find((c) => c.status === CardStatus.ACTIVE) || farmer.cards[0];

    if (!targetCard) {
      res.status(404).json({ success: false, message: 'No card found for this farmer.' });
      return;
    }

    if (status === CardStatus.ACTIVE) {
      if (farmer.eligibilityStatus !== EligibilityStatus.ELIGIBLE || !farmer.isActive) {
        res.status(400).json({
          success: false,
          message: `Cannot activate card while farmer is ${farmer.eligibilityStatus}. Set farmer eligibility to ELIGIBLE first.`,
        });
        return;
      }

      await prisma.farmerCard.updateMany({
        where: { farmerId, id: { not: targetCard.id }, status: CardStatus.ACTIVE },
        data: {
          status: CardStatus.DEACTIVATED,
          deactivatedAt: new Date(),
          deactivationReason: 'Superseded by reactivated card',
        },
      });
    }

    const updatedCard = await prisma.farmerCard.update({
      where: { id: targetCard.id },
      data: {
        status,
        deactivatedAt: status === CardStatus.ACTIVE ? null : new Date(),
        deactivationReason:
          status === CardStatus.ACTIVE
            ? null
            : reason?.trim() || (status === CardStatus.LOST ? 'Reported lost' : 'Deactivated by Agriculture Office'),
      },
    });

    await logAudit({
      userId: req.user?.userId,
      action: 'UPDATE_FARMER_CARD_STATUS',
      entityType: 'FarmerCard',
      entityId: updatedCard.id,
      details: { farmerId, status, reason },
      ipAddress: req.ip,
    });

    res.json({
      success: true,
      message: `Card status updated to ${status}`,
      card: updatedCard,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to update card status', error });
  }
};

export const bulkImportFarmers = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { farmers: list } = req.body;

    if (!Array.isArray(list) || list.length === 0) {
      res.status(400).json({ success: false, message: 'Farmer records array is required.' });
      return;
    }

    const defaultKebele = await prisma.kebele.findFirst();
    if (!defaultKebele) {
      res.status(400).json({ success: false, message: 'No Kebeles configured in the system.' });
      return;
    }

    let createdCount = 0;
    const errors: string[] = [];

    for (const item of list) {
      try {
        const farmerCode = await generateFarmerCode();
        const cardSerialNumber = `BD-CARD-${currentEthiopian().year}-${farmerCode.replace('FR-', '')}`;
        const qrToken = `QR-${farmerCode}-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;

        await prisma.farmer.create({
          data: {
            farmerCode,
            fullName: item.fullName || 'Farmer',
            phone: item.phone || '+251 900 000 000',
            nationalId: item.nationalId || null,
            kebeleId: item.kebeleId || defaultKebele.id,
            eligibilityStatus: EligibilityStatus.ELIGIBLE,
            isActive: true,
            irrigationProfile: {
              create: {
                landSizeHectares: parseFloat(item.landSizeHectares) || 2.0,
                waterSource: WaterSource.LAKE_TANA,
                pumpFuelType: item.pumpFuelType || 'Diesel',
                pumpHorsepower: item.pumpHorsepower || '10 HP',
                primaryCrops: item.primaryCrops || 'Vegetables',
                irrigationSeason: 'Bega / Dry Season 2026',
              },
            },
            cards: {
              create: {
                cardSerialNumber,
                qrToken,
                status: CardStatus.ACTIVE,
                issuedAt: new Date(),
              },
            },
          },
        });
        createdCount++;
      } catch (err: any) {
        errors.push(`Error importing ${item.fullName}: ${err.message}`);
      }
    }

    await logAudit({
      userId: req.user?.userId,
      action: 'BULK_IMPORT_FARMERS',
      entityType: 'Farmer',
      details: { importedCount: createdCount, errorsCount: errors.length },
      ipAddress: req.ip,
    });

    res.json({
      success: true,
      message: `Successfully imported ${createdCount} farmers`,
      createdCount,
      errors,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to import farmers', error });
  }
};

export const uploadFarmerPhoto = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    if (!req.file) {
      res.status(400).json({ success: false, message: 'No image file uploaded' });
      return;
    }

    const farmer = await prisma.farmer.findFirst({
      where: { OR: [{ id }, { farmerCode: id }] },
    });

    if (!farmer) {
      res.status(404).json({ success: false, message: 'Farmer not found' });
      return;
    }

    const photoUrl = `/uploads/farmers/${req.file.filename}`;

    const updated = await prisma.farmer.update({
      where: { id: farmer.id },
      data: { photoUrl },
      include: {
        kebele: { include: { location: true } },
        irrigationProfile: true,
        cards: { where: { status: CardStatus.ACTIVE }, take: 1 },
      },
    });

    await logAudit({
      userId: req.user?.userId,
      action: 'UPDATE_FARMER_PHOTO',
      entityType: 'Farmer',
      entityId: farmer.id,
      details: { farmerCode: farmer.farmerCode, photoUrl },
      ipAddress: req.ip,
    });

    res.json({
      success: true,
      message: 'Farmer photo uploaded successfully',
      photoUrl,
      farmer: updated,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to upload photo', error });
  }
};

export const logCardPrint = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { printType = 'SINGLE_BOTH', cardSerialNumber } = req.body;

    const farmer = await prisma.farmer.findFirst({
      where: { OR: [{ id }, { farmerCode: id }] },
      include: { cards: { where: { status: CardStatus.ACTIVE }, take: 1 } },
    });

    if (!farmer) {
      res.status(404).json({ success: false, message: 'Farmer not found' });
      return;
    }

    await logAudit({
      userId: req.user?.userId,
      action: 'PRINT_FARMER_CARD',
      entityType: 'FarmerCard',
      entityId: farmer.cards[0]?.id || farmer.id,
      details: {
        farmerId: farmer.id,
        farmerCode: farmer.farmerCode,
        cardSerialNumber: cardSerialNumber || farmer.cards[0]?.cardSerialNumber,
        printType,
        printedBy: req.user?.username,
      },
      ipAddress: req.ip,
    });

    res.json({
      success: true,
      message: 'Card print logged successfully',
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to log card print', error });
  }
};

/**
 * Helper to safely resolve the farmer uploads directory
 */
const getFarmerUploadDir = (): string => {
  const candidates = [
    path.resolve(process.cwd(), 'uploads/farmers'),
    path.resolve(process.cwd(), 'server/uploads/farmers'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(dir)) return dir;
  }
  return candidates[0];
};

/**
 * Helper to safely stream a photo with security headers
 */
const sendSafePhoto = (filePath: string, res: Response): void => {
  const ext = path.extname(filePath).toLowerCase();
  const mimeTypes: Record<string, string> = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
  };
  const contentType = mimeTypes[ext] || 'image/jpeg';

  res.setHeader('Content-Type', contentType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-transform, max-age=3600');
  res.setHeader('Content-Security-Policy', "default-src 'none'");

  res.sendFile(filePath);
};

/**
 * GET /api/farmers/:id/photo
 * Securely streams a farmer's photo by Farmer ID or Farmer Code
 */
export const getFarmerPhoto = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    if (!id || typeof id !== 'string') {
      res.status(400).json({ success: false, message: 'Invalid farmer identifier.' });
      return;
    }

    const farmer = await prisma.farmer.findFirst({
      where: {
        OR: [{ id }, { farmerCode: id }],
      },
      select: {
        id: true,
        farmerCode: true,
        photoUrl: true,
      },
    });

    if (!farmer) {
      res.status(404).json({ success: false, message: 'Farmer not found.' });
      return;
    }

    if (!farmer.photoUrl) {
      res.status(404).json({ success: false, message: 'Farmer has no photo uploaded.' });
      return;
    }

    const filename = path.basename(farmer.photoUrl);
    const safeFilenameRegex = /^[a-zA-Z0-9_\-]+\.(jpg|jpeg|png|webp)$/i;
    if (!safeFilenameRegex.test(filename)) {
      res.status(400).json({ success: false, message: 'Invalid photo filename.' });
      return;
    }

    const uploadDir = getFarmerUploadDir();
    const filePath = path.resolve(uploadDir, filename);

    // Path confinement check
    if (!filePath.startsWith(uploadDir)) {
      res.status(400).json({ success: false, message: 'Directory traversal attempt detected.' });
      return;
    }

    if (!fs.existsSync(filePath)) {
      res.status(404).json({ success: false, message: 'Photo file not found on disk.' });
      return;
    }

    sendSafePhoto(filePath, res);
  } catch (error: any) {
    console.error('Error serving farmer photo by ID:', error);
    res.status(500).json({ success: false, message: 'Failed to retrieve farmer photo.', error: error?.message });
  }
};

/**
 * GET /api/farmers/photo/:filename
 * Securely streams a farmer's photo by filename with strict validation
 */
export const getFarmerPhotoByFilename = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { filename } = req.params;

    if (!filename || typeof filename !== 'string') {
      res.status(400).json({ success: false, message: 'Filename parameter is required.' });
      return;
    }

    // Strict filename format validation: only alphanumeric, underscore, hyphen, and valid extension
    const safeFilenameRegex = /^[a-zA-Z0-9_\-]+\.(jpg|jpeg|png|webp)$/i;
    if (!safeFilenameRegex.test(filename)) {
      res.status(400).json({ success: false, message: 'Invalid or malformed photo filename.' });
      return;
    }

    const cleanFilename = path.basename(filename);
    const uploadDir = getFarmerUploadDir();
    const filePath = path.resolve(uploadDir, cleanFilename);

    // Path confinement check
    if (!filePath.startsWith(uploadDir)) {
      res.status(400).json({ success: false, message: 'Directory traversal attempt detected.' });
      return;
    }

    // Ensure photo belongs to a legitimate farmer in the system (no arbitrary file browsing)
    const farmerWithPhoto = await prisma.farmer.findFirst({
      where: {
        photoUrl: { contains: cleanFilename },
      },
      select: { id: true },
    });

    if (!farmerWithPhoto) {
      res.status(404).json({ success: false, message: 'Photo not associated with any registered farmer.' });
      return;
    }

    if (!fs.existsSync(filePath)) {
      res.status(404).json({ success: false, message: 'Photo file not found on disk.' });
      return;
    }

    sendSafePhoto(filePath, res);
  } catch (error: any) {
    console.error('Error serving farmer photo by filename:', error);
    res.status(500).json({ success: false, message: 'Failed to retrieve farmer photo.', error: error?.message });
  }
};
