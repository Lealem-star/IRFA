import { Response } from 'express';
import prisma from '../config/db.js';
import { AuthenticatedRequest } from '../types/auth.js';
import { dispenseFuelSchema } from '../validators/dispense.validator.js';
import { DispenseError, dispenseFuelWithinTransaction } from '../services/dispense.service.js';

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
