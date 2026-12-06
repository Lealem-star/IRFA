import { createHash } from 'node:crypto';
import { Response } from 'express';
import prisma from '../config/db.js';
import { AuthenticatedRequest } from '../types/auth.js';
import { dispenseFuelSchema } from '../validators/dispense.validator.js';
import { DispenseError, dispenseFuelWithinTransaction } from '../services/dispense.service.js';
import { AllocationStatus, AssignmentStatus, AuthStatus, CardStatus, EligibilityStatus, VerificationResult } from '@prisma/client';
import { currentEthiopian } from '../utils/ethiopianCalendar.js';
import { signDispenseVerificationToken } from '../config/jwt.js';

export const dispenseFuel = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  if (!req.user) {
    res.status(401).json({ success: false, code: 'AUTHENTICATION_REQUIRED', message: 'Authentication required.' });
    return;
  }

  if (req.user.role !== 'STATION_ADMIN') {
    res.status(403).json({ success: false, code: 'STATION_REPRESENTATIVE_REQUIRED', message: 'Station representative access is required.' });
    return;
  }

  const operatorId = req.user.userId;
  const stationId = req.user.fuelStationId;
  if (!stationId) {
    res.status(403).json({
      success: false,
      code: 'REPRESENTATIVE_NOT_ASSIGNED',
      message: 'Representative is not linked to a fuel station.',
    });
    return;
  }

  const parsed = dispenseFuelSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      code: 'INVALID_DISPENSE_REQUEST',
      message: parsed.error.issues[0]?.message || 'Invalid dispensing request.',
    });
    return;
  }

  try {
    const result = await prisma.$transaction(
      (tx) =>
        dispenseFuelWithinTransaction(tx, {
          ...parsed.data,
          operatorId,
          stationId,
          ipAddress: req.ip,
        }),
      { maxWait: 20000, timeout: 45000 }
    );

    if (result.kind === 'replayed') {
      const receipt = await prisma.fuelTransaction.findUnique({
        where: { id: result.transactionId },
        include: {
          farmer: { include: { kebele: true } },
          fuelType: true,
          fuelStation: true,
          operator: { select: { id: true, fullName: true, username: true } },
        },
      });

      if (!receipt) {
        throw new Error('Committed idempotency record could not be loaded.');
      }

      res.status(200).json({
        success: true,
        message: `Idempotent replay: Fuel dispensing previously recorded with Receipt #${receipt.receiptNumber}`,
        receipt,
        remainingBalance: result.remainingBalance,
      });
      return;
    }

    res.status(201).json({
      success: true,
      message: `Fuel dispensing recorded successfully. Receipt #${result.receipt.receiptNumber}`,
      receipt: result.receipt,
      remainingBalance: result.remainingBalance,
      remainingMonthlyAllocation: result.remainingMonthlyAllocation,
    });
  } catch (error) {
    if (error instanceof DispenseError) {
      res.status(error.statusCode).json({ success: false, code: error.code, message: error.message });
      return;
    }

    console.error('Dispensing failed:', error);
    res.status(500).json({
      success: false,
      code: 'DISPENSING_FAILED',
      message: 'Fuel dispensing could not be completed.',
    });
  }
};

export const listTransactions = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { search, stationId, fuelTypeId, page = '1', limit = '15' } = req.query;

    const where: any = {};

    // Station scoping
    if (req.user?.role === 'STATION_ADMIN') {
      if (!req.user.fuelStationId) {
        res.status(403).json({
          success: false,
          code: 'REPRESENTATIVE_NOT_ASSIGNED',
          message: 'Forbidden: User is not linked to any active Fuel Station.',
        });
        return;
      }
      if (stationId && String(stationId) !== req.user.fuelStationId) {
        res.status(403).json({
          success: false,
          code: 'CROSS_STATION_ACCESS_DENIED',
          message: 'Forbidden: Station representative cannot access transactions from another fuel station.',
        });
        return;
      }
      where.fuelStationId = req.user.fuelStationId;
    } else if (stationId) {
      where.fuelStationId = stationId as string;
    }

    if (fuelTypeId) where.fuelTypeId = fuelTypeId as string;

    if (search) {
      where.OR = [
        { receiptNumber: { contains: search as string } },
        { farmer: { fullName: { contains: search as string } } },
        { farmer: { farmerCode: { contains: search as string } } },
      ];
    }

    const skip = (parseInt(page as string) - 1) * parseInt(limit as string);
    const take = parseInt(limit as string);

    const [total, transactions] = await Promise.all([
      prisma.fuelTransaction.count({ where }),
      prisma.fuelTransaction.findMany({
        where,
        skip,
        take,
        include: {
          farmer: {
            include: { kebele: true },
          },
          fuelType: true,
          fuelStation: true,
          operator: {
            select: { id: true, fullName: true, username: true },
          },
        },
        orderBy: { transactionDate: 'desc' },
      }),
    ]);

    res.json({
      success: true,
      data: transactions,
      pagination: {
        total,
        page: parseInt(page as string),
        limit: take,
        totalPages: Math.ceil(total / take),
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to retrieve transactions', error });
  }
};

/**
 * Station Representative Offline Mode: Download active authorized farmer roster for this station.
 */
export const getOfflineStationRoster = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const stationId = req.user?.fuelStationId;
    if (!stationId) {
      res.status(403).json({ success: false, message: 'Representative is not linked to a fuel station.' });
      return;
    }

    const now = new Date();
    const eth = currentEthiopian(now);

    const assignments = await prisma.stationSubCityAssignment.findMany({
      where: { fuelStationId: stationId, status: AssignmentStatus.ACTIVE },
      select: { subCityId: true, subCity: { select: { name: true } } },
    });
    const subCityIds = assignments.map((a) => a.subCityId);
    if (subCityIds.length === 0) {
      res.json({ success: true, cachedAt: now.toISOString(), items: [] });
      return;
    }

    const station = await prisma.fuelStation.findUnique({
      where: { id: stationId },
      select: { id: true, name: true, code: true, isActive: true },
    });
    if (!station || !station.isActive) {
      res.status(403).json({ success: false, message: 'Assigned fuel station is inactive.' });
      return;
    }

    const farmers = await prisma.farmer.findMany({
      where: {
        isActive: true,
        eligibilityStatus: EligibilityStatus.ELIGIBLE,
        OR: [
          { subCityId: { in: subCityIds } },
          { kebele: { subCityId: { in: subCityIds } } },
        ],
        cards: {
          some: {
            status: CardStatus.ACTIVE,
            OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
          },
        },
        authorizations: {
          some: {
            status: AuthStatus.ACTIVE,
            remainingLiters: { gt: 0 },
            validFrom: { lte: now },
            validTo: { gte: now },
          },
        },
      },
      include: {
        subCity: { select: { id: true, name: true } },
        kebele: { select: { id: true, name: true, subCity: { select: { id: true, name: true } } } },
        irrigationProfile: true,
        cards: {
          where: {
            status: CardStatus.ACTIVE,
            OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
          },
          orderBy: { issuedAt: 'desc' },
          take: 1,
        },
        authorizations: {
          where: {
            status: AuthStatus.ACTIVE,
            remainingLiters: { gt: 0 },
            validFrom: { lte: now },
            validTo: { gte: now },
          },
          include: { fuelType: true },
        },
        allocations: {
          where: {
            month: eth.month,
            year: eth.year,
            status: AllocationStatus.ACTIVE,
            remainingLiters: { gt: 0 },
          },
        },
      },
    });

    const items = farmers
      .map((farmer) => {
        const card = farmer.cards[0];
        if (!card) return null;

        const allocByFuel = new Map(farmer.allocations.map((a) => [a.fuelTypeId, Number(a.remainingLiters)]));
        const usableAuths = farmer.authorizations
          .filter((auth) => (allocByFuel.get(auth.fuelTypeId) || 0) > 0)
          .map((auth) => ({
            id: auth.id,
            authCode: auth.authCode,
            fuelTypeId: auth.fuelTypeId,
            fuelType: auth.fuelType.name,
            fuelTypeCode: auth.fuelType.code,
            authorizedLiters: Number(auth.authorizedLiters),
            consumedLiters: Number(auth.consumedLiters),
            remainingLiters: Number(auth.remainingLiters),
            monthlyRemainingLiters: allocByFuel.get(auth.fuelTypeId) || 0,
            validFrom: auth.validFrom.toISOString(),
            validTo: auth.validTo.toISOString(),
            stationName: station.name,
            stationCode: station.code,
          }));

        if (usableAuths.length === 0) return null;

        const subCityName = farmer.subCity?.name || farmer.kebele?.subCity?.name || '';
        return {
          qrToken: card.qrToken,
          cardSerialNumber: card.cardSerialNumber,
          farmer: {
            id: farmer.id,
            farmerCode: farmer.farmerCode,
            fullName: farmer.fullName,
            phone: farmer.phone,
            photoUrl: farmer.photoUrl,
            kebele: farmer.kebele?.name || '',
            subCity: subCityName,
            subCityId: farmer.subCityId || farmer.kebele?.subCity?.id || '',
            landSize: farmer.irrigationProfile?.landSizeHectares,
            waterSource: farmer.irrigationProfile?.waterSource,
            pumpFuelType: farmer.irrigationProfile?.pumpFuelType,
            pumpHorsepower: farmer.irrigationProfile?.pumpHorsepower,
          },
          availableAuthorizations: usableAuths,
        };
      })
      .filter(Boolean);

    res.json({
      success: true,
      cachedAt: now.toISOString(),
      station,
      items,
    });
  } catch (error) {
    console.error('Failed to build offline station roster:', error);
    res.status(500).json({ success: false, message: 'Failed to load offline station roster' });
  }
};

export async function processOfflineSyncItem(params: {
  clientTxId: string;
  authorizationId: string;
  quantityLiters: number;
  notes?: string;
  operatorId: string;
  stationId: string;
  ipAddress?: string;
  db?: typeof prisma;
}): Promise<{
  clientTxId: string;
  status: 'SYNCED' | 'REPLAYED' | 'FAILED';
  receiptNumber?: string;
  remainingBalance?: number;
  error?: string;
  code?: string;
}> {
  const { clientTxId, authorizationId, quantityLiters, notes, operatorId, stationId, ipAddress } = params;
  const db = params.db || prisma;

  if (!clientTxId || !authorizationId || !Number.isFinite(quantityLiters) || quantityLiters <= 0) {
    return {
      clientTxId: clientTxId || 'unknown',
      status: 'FAILED',
      code: 'INVALID_SYNC_ITEM',
      error: 'Invalid offline transaction payload.',
    };
  }

  try {
    const idempotencyMarker = `[DISPENSE:${createHash('sha256').update(clientTxId).digest('hex')}]`;
    const outcome = await db.$transaction(
      async (tx) => {
        // Check idempotency BEFORE creating a new VerificationLog
        const existingTx = await tx.fuelTransaction.findFirst({
          where: {
            operatorId,
            notes: { contains: idempotencyMarker },
          },
          select: {
            id: true,
            fuelAuthorizationId: true,
            quantityLiters: true,
            fuelStationId: true,
            fuelAuthorization: { select: { remainingLiters: true } },
          },
        });

        if (existingTx) {
          const sameRequest =
            existingTx.fuelAuthorizationId === authorizationId &&
            Number(existingTx.quantityLiters) === quantityLiters &&
            existingTx.fuelStationId === stationId;
          if (!sameRequest) {
            throw new DispenseError(
              'This offline transaction ID was already used for a different dispensing request.',
              'IDEMPOTENCY_KEY_REUSED',
              409
            );
          }
          return {
            kind: 'replayed' as const,
            transactionId: existingTx.id,
            remainingBalance: Number(existingTx.fuelAuthorization?.remainingLiters || 0),
          };
        }

        const auth = await tx.fuelAuthorization.findUnique({
          where: { id: authorizationId },
          select: {
            id: true,
            farmerId: true,
            fuelTypeId: true,
            validFrom: true,
            validTo: true,
            farmer: {
              select: {
                cards: {
                  where: { status: CardStatus.ACTIVE },
                  orderBy: { issuedAt: 'desc' },
                  take: 1,
                  select: { id: true, qrToken: true },
                },
              },
            },
          },
        });

        const card = auth?.farmer?.cards[0];
        if (!auth || !card) {
          throw new DispenseError('Authorization or active farmer card not found.', 'CARD_INACTIVE', 403);
        }

        const vLog = await tx.verificationLog.create({
          data: {
            fuelStationId: stationId,
            operatorId,
            farmerId: auth.farmerId,
            scannedToken: card.qrToken,
            result: VerificationResult.SUCCESS,
            ipAddress,
          },
        });

        const token = signDispenseVerificationToken({
          purpose: 'fuel-dispense',
          jti: clientTxId,
          verificationLogId: vLog.id,
          cardId: card.id,
          farmerId: auth.farmerId,
          authorizationId: auth.id,
          fuelTypeId: auth.fuelTypeId,
          stationId,
          operatorId,
          validFrom: auth.validFrom.toISOString(),
          validTo: auth.validTo.toISOString(),
        });

        return dispenseFuelWithinTransaction(tx, {
          authorizationId: auth.id,
          quantityLiters,
          notes: notes ? `[Offline Sync] ${notes}` : '[Offline Sync]',
          verificationToken: token,
          operatorId,
          stationId,
          ipAddress,
        });
      },
      { maxWait: 20000, timeout: 45000 }
    );

    return {
      clientTxId,
      status: outcome.kind === 'replayed' ? 'REPLAYED' : 'SYNCED',
      receiptNumber: outcome.kind === 'created' ? outcome.receipt.receiptNumber : undefined,
      remainingBalance: outcome.remainingBalance,
    };
  } catch (err: any) {
    return {
      clientTxId,
      status: 'FAILED',
      code: err instanceof DispenseError ? err.code : 'SYNC_ERROR',
      error: err?.message || 'Failed to sync offline dispense.',
    };
  }
}

/**
 * Station Representative Offline Sync: Replay queued offline dispenses securely with idempotency.
 */
export const syncOfflineTransactions = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const operatorId = req.user?.userId;
  const stationId = req.user?.fuelStationId;

  if (!operatorId || !stationId) {
    res.status(403).json({ success: false, message: 'Station representative assignment required.' });
    return;
  }

  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  if (items.length === 0) {
    res.json({ success: true, results: [] });
    return;
  }

  const results = [];
  for (const rawItem of items) {
    const result = await processOfflineSyncItem({
      clientTxId: typeof rawItem?.clientTxId === 'string' ? rawItem.clientTxId.trim() : '',
      authorizationId: typeof rawItem?.authorizationId === 'string' ? rawItem.authorizationId : '',
      quantityLiters: Number(rawItem?.quantityLiters),
      notes: typeof rawItem?.notes === 'string' ? rawItem.notes : undefined,
      operatorId,
      stationId,
      ipAddress: req.ip,
    });
    results.push(result);
  }

  res.json({ success: true, results });
};
