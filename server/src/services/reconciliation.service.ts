import { AssignmentStatus, DiscrepancyStatus, Prisma, UserRole } from '@prisma/client';
import prisma from '../config/db.js';
import {
  agricultureFindingsSchema,
  reportHistoricalItemSchema,
  tradeReviewDiscrepancySchema,
} from '../validators/reconciliation.validator.js';
import { addisAbabaMidnightUtc } from '../utils/ethiopianCalendar.js';

export class ReconciliationError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly statusCode: number
  ) {
    super(message);
    this.name = 'ReconciliationError';
  }
}

export const ALLOWED_DISCREPANCY_TRANSITIONS: Record<DiscrepancyStatus, DiscrepancyStatus[]> = {
  REPORTED: [DiscrepancyStatus.UNDER_INVESTIGATION, DiscrepancyStatus.DISMISSED_NO_DISPENSE],
  UNDER_INVESTIGATION: [
    DiscrepancyStatus.VERIFIED_PHYSICAL_DISPENSE,
    DiscrepancyStatus.DISMISSED_NO_DISPENSE,
  ],
  VERIFIED_PHYSICAL_DISPENSE: [DiscrepancyStatus.RESOLVED],
  DISMISSED_NO_DISPENSE: [DiscrepancyStatus.RESOLVED],
  RESOLVED: [],
};

export function isValidDiscrepancyTransition(
  from: DiscrepancyStatus,
  to: DiscrepancyStatus
): boolean {
  return ALLOWED_DISCREPANCY_TRANSITIONS[from]?.includes(to) ?? false;
}

export function parseUntrustedLocalTimestamp(
  raw?: string | null,
  now: Date = new Date()
): { date: Date | null; valid: boolean } {
  if (!raw || typeof raw !== 'string') return { date: null, valid: false };
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return { date: null, valid: false };
  const maxFutureMs = now.getTime() + 24 * 60 * 60 * 1000;
  const minPastMs = Date.UTC(2020, 0, 1);
  if (parsed.getTime() > maxFutureMs || parsed.getTime() < minPastMs) {
    return { date: null, valid: false };
  }
  return { date: parsed, valid: true };
}

export interface BatchItemOutcome {
  clientTxId: string;
  outcome: 'CREATED' | 'ALREADY_REPORTED' | 'CONFLICT' | 'INVALID';
  statusCode?: number;
  discrepancyId?: string;
  status?: DiscrepancyStatus;
  code?: string;
  error?: string;
}

function isP2002Error(err: unknown): boolean {
  return (
    Boolean(err) &&
    typeof err === 'object' &&
    (err as any).code === 'P2002'
  );
}

export async function reportHistoricalDiscrepancyItem(params: {
  rawItem: unknown;
  stationId: string;
  operatorId: string;
  ipAddress?: string;
  userAgent?: string;
  db?: typeof prisma;
}): Promise<BatchItemOutcome> {
  const db = params.db || prisma;
  const rawTxId =
    params.rawItem && typeof params.rawItem === 'object' && typeof (params.rawItem as any).clientTxId === 'string'
      ? (params.rawItem as any).clientTxId.trim()
      : 'unknown';

  const parsed = reportHistoricalItemSchema.safeParse(params.rawItem);
  if (!parsed.success) {
    return {
      clientTxId: rawTxId || 'unknown',
      outcome: 'INVALID',
      code: 'INVALID_RECORD',
      error: parsed.error.issues[0]?.message || 'Invalid historical record payload.',
    };
  }

  const data = parsed.data;
  const localTs = parseUntrustedLocalTimestamp(data.localCreatedAt);

  try {
    const created = await db.$transaction(async (tx) => {
      // Check existing before insert
      const existing = await tx.offlineDiscrepancy.findUnique({
        where: { clientTxId: data.clientTxId },
        select: { id: true, fuelStationId: true, status: true },
      });

      if (existing) {
        if (existing.fuelStationId !== params.stationId) {
          throw new ReconciliationError(
            'clientTxId was already reported by another fuel station.',
            'CLIENT_TX_ID_STATION_CONFLICT',
            409
          );
        }
        return { kind: 'existing' as const, record: existing };
      }

      // Server-side reference resolution (never trust client IDs blindly)
      const farmer = await tx.farmer.findFirst({
        where: data.farmerId
          ? { OR: [{ id: data.farmerId }, { farmerCode: data.farmerCode }] }
          : { farmerCode: data.farmerCode },
        select: {
          id: true,
          subCityId: true,
          subCity: { select: { id: true, name: true } },
          kebele: { select: { subCityId: true, subCity: { select: { id: true, name: true } } } },
        },
      });

      const resolvedSubCityId = farmer?.subCityId || farmer?.kebele?.subCityId || null;
      const resolvedSubCityName = farmer?.subCity?.name || farmer?.kebele?.subCity?.name || null;

      let resolvedAuthId: string | null = null;
      if (data.authorizationId && farmer) {
        const auth = await tx.fuelAuthorization.findFirst({
          where: { id: data.authorizationId, farmerId: farmer.id },
          select: { id: true },
        });
        resolvedAuthId = auth?.id || null;
      }

      const fuelType = await tx.fuelType.findFirst({
        where: {
          OR: [
            { name: data.fuelType },
            { code: data.fuelType.toUpperCase() },
          ],
        },
        select: { id: true },
      });

      // Report-time assignment snapshot (clearly labeled as report-time, not event-time)
      let assignmentStatusSnapshot: string = 'NONE';
      if (resolvedSubCityId) {
        const subCityAssign = await tx.stationSubCityAssignment.findUnique({
          where: {
            subCityId_fuelStationId: {
              subCityId: resolvedSubCityId,
              fuelStationId: params.stationId,
            },
          },
          select: { status: true },
        });
        if (subCityAssign) {
          assignmentStatusSnapshot = subCityAssign.status;
        }
      }

      const discrepancy = await tx.offlineDiscrepancy.create({
        data: {
          clientTxId: data.clientTxId,
          fuelStationId: params.stationId,
          reportedById: params.operatorId,
          farmerId: farmer?.id || null,
          farmerCodeSnapshot: data.farmerCode,
          farmerNameSnapshot: data.farmerName,
          fuelAuthorizationId: resolvedAuthId,
          fuelTypeId: fuelType?.id || null,
          fuelTypeNameSnapshot: data.fuelType,
          quantityLiters: data.quantityLiters,
          localNotes: data.localNotes || null,
          localCreatedAt: localTs.date,
          localTimestampValid: localTs.valid,
          subCityIdSnapshot: resolvedSubCityId,
          subCityNameSnapshot: resolvedSubCityName,
          stationAssignmentStatusSnapshot: assignmentStatusSnapshot,
          failureCode: data.failureCode || (farmer ? 'PRE_PHASE_2G_PRESERVED' : 'UNRESOLVED_FARMER_REFERENCE'),
          failureReason: data.failureReason || null,
          status: DiscrepancyStatus.REPORTED,
        },
      });

      await tx.offlineDiscrepancyHistory.create({
        data: {
          discrepancyId: discrepancy.id,
          action: 'REPORTED',
          fromStatus: null,
          toStatus: DiscrepancyStatus.REPORTED,
          actorId: params.operatorId,
          notes: data.failureReason || 'Historical offline record submitted for investigation',
        },
      });

      await tx.auditLog.create({
        data: {
          userId: params.operatorId,
          action: 'OFFLINE_DISCREPANCY_REPORTED',
          entityType: 'OfflineDiscrepancy',
          entityId: discrepancy.id,
          details: JSON.stringify({
            clientTxId: data.clientTxId,
            fuelStationId: params.stationId,
            quantityLiters: data.quantityLiters,
            status: DiscrepancyStatus.REPORTED,
          }),
          ipAddress: params.ipAddress,
          userAgent: params.userAgent,
        },
      });

      return { kind: 'created' as const, record: discrepancy };
    });

    if (created.kind === 'existing') {
      return {
        clientTxId: data.clientTxId,
        outcome: 'ALREADY_REPORTED',
        discrepancyId: created.record.id,
        status: created.record.status,
      };
    }

    return {
      clientTxId: data.clientTxId,
      outcome: 'CREATED',
      discrepancyId: created.record.id,
      status: created.record.status,
    };
  } catch (err: any) {
    if (err instanceof ReconciliationError && err.statusCode === 409) {
      return {
        clientTxId: data.clientTxId,
        outcome: 'CONFLICT',
        statusCode: 409,
        code: err.code,
        error: err.message,
      };
    }

    // Race-safe P2002 recovery: transaction rolled back cleanly; re-read committed row
    if (isP2002Error(err)) {
      const winner = await db.offlineDiscrepancy.findUnique({
        where: { clientTxId: data.clientTxId },
        select: { id: true, fuelStationId: true, status: true },
      });
      if (winner) {
        if (winner.fuelStationId !== params.stationId) {
          return {
            clientTxId: data.clientTxId,
            outcome: 'CONFLICT',
            statusCode: 409,
            code: 'CLIENT_TX_ID_STATION_CONFLICT',
            error: 'clientTxId was already reported by another fuel station.',
          };
        }
        return {
          clientTxId: data.clientTxId,
          outcome: 'ALREADY_REPORTED',
          discrepancyId: winner.id,
          status: winner.status,
        };
      }
    }

    return {
      clientTxId: data.clientTxId,
      outcome: 'INVALID',
      code: 'REPORT_FAILED',
      error: 'Unable to record historical discrepancy.',
    };
  }
}

export async function listDiscrepancies(params: {
  role: UserRole;
  userStationId?: string | null;
  stationId?: string;
  subCityId?: string;
  search?: string;
  fuelTypeId?: string;
  status?: DiscrepancyStatus;
  fromDate?: string;
  toDate?: string;
  page?: number;
  limit?: number;
  db?: typeof prisma;
}) {
  const db = params.db || prisma;
  const page = Math.max(1, params.page || 1);
  const limit = Math.min(100, Math.max(1, params.limit || 20));
  const skip = (page - 1) * limit;

  const where: Prisma.OfflineDiscrepancyWhereInput = {};

  if (params.role === UserRole.STATION_ADMIN) {
    if (!params.userStationId) {
      throw new ReconciliationError('Representative is not assigned to a fuel station.', 'REPRESENTATIVE_NOT_ASSIGNED', 403);
    }
    where.fuelStationId = params.userStationId;
  } else if (params.stationId) {
    where.fuelStationId = params.stationId;
  }

  if (params.subCityId) {
    where.subCityIdSnapshot = params.subCityId;
  }
  if (params.fuelTypeId) {
    where.fuelTypeId = params.fuelTypeId;
  }
  if (params.status) {
    where.status = params.status;
  }
  if (params.search) {
    where.OR = [
      { clientTxId: { contains: params.search } },
      { farmerCodeSnapshot: { contains: params.search } },
      { farmerNameSnapshot: { contains: params.search } },
    ];
  }

  if (params.fromDate || params.toDate) {
    const reportedAtFilter: Prisma.DateTimeFilter = {};
    if (params.fromDate) {
      const [y, m, d] = params.fromDate.split('-').map(Number);
      if (y && m && d) reportedAtFilter.gte = addisAbabaMidnightUtc(y, m, d);
    }
    if (params.toDate) {
      const [y, m, d] = params.toDate.split('-').map(Number);
      if (y && m && d) {
        const next = new Date(Date.UTC(y, m - 1, d + 1));
        reportedAtFilter.lt = addisAbabaMidnightUtc(
          next.getUTCFullYear(),
          next.getUTCMonth() + 1,
          next.getUTCDate()
        );
      }
    }
    where.reportedAt = reportedAtFilter;
  }

  const [total, items] = await Promise.all([
    db.offlineDiscrepancy.count({ where }),
    db.offlineDiscrepancy.findMany({
      where,
      skip,
      take: limit,
      orderBy: { reportedAt: 'desc' },
      include: {
        fuelStation: { select: { id: true, name: true, code: true } },
        reportedBy: { select: { id: true, fullName: true, username: true } },
        reviewedBy: { select: { id: true, fullName: true, username: true } },
        agricultureReviewedBy: { select: { id: true, fullName: true, username: true } },
        fuelType: { select: { id: true, name: true, code: true } },
      },
    }),
  ]);

  return {
    success: true,
    data: items,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function getDiscrepancyDetail(params: {
  id: string;
  role: UserRole;
  userStationId?: string | null;
  db?: typeof prisma;
}) {
  const db = params.db || prisma;
  const discrepancy = await db.offlineDiscrepancy.findUnique({
    where: { id: params.id },
    include: {
      fuelStation: { select: { id: true, name: true, code: true } },
      reportedBy: { select: { id: true, fullName: true, username: true, role: true } },
      reviewedBy: { select: { id: true, fullName: true, username: true, role: true } },
      agricultureReviewedBy: { select: { id: true, fullName: true, username: true, role: true } },
      fuelType: { select: { id: true, name: true, code: true } },
      farmer: {
        select: {
          id: true,
          farmerCode: true,
          fullName: true,
          eligibilityStatus: true,
          isActive: true,
        },
      },
      history: {
        orderBy: { createdAt: 'asc' },
        include: {
          actor: { select: { id: true, fullName: true, username: true, role: true } },
        },
      },
    },
  });

  if (!discrepancy) {
    throw new ReconciliationError('Discrepancy record not found.', 'DISCREPANCY_NOT_FOUND', 404);
  }

  if (params.role === UserRole.STATION_ADMIN && discrepancy.fuelStationId !== params.userStationId) {
    throw new ReconciliationError('Forbidden: Cannot access another station discrepancy.', 'CROSS_STATION_FORBIDDEN', 403);
  }

  const assignmentAuditLogs = await db.auditLog.findMany({
    where: {
      entityType: { in: ['StationSubCityAssignment', 'StationAssignment'] },
      details: { contains: discrepancy.fuelStationId },
    },
    take: 10,
    orderBy: { createdAt: 'desc' },
    select: { id: true, action: true, details: true, createdAt: true },
  });

  return {
    success: true,
    discrepancy,
    assignmentAuditContext: assignmentAuditLogs,
  };
}

export async function recordAgricultureFindings(params: {
  id: string;
  userId: string;
  rawBody: unknown;
  ipAddress?: string;
  userAgent?: string;
  db?: typeof prisma;
}) {
  const db = params.db || prisma;
  const parsed = agricultureFindingsSchema.safeParse(params.rawBody);
  if (!parsed.success) {
    throw new ReconciliationError(
      parsed.error.issues[0]?.message || 'Invalid Agriculture findings payload.',
      'INVALID_AGRICULTURE_FINDINGS',
      400
    );
  }

  const updated = await db.$transaction(async (tx) => {
    const cur = await tx.offlineDiscrepancy.findUnique({
      where: { id: params.id },
      select: { id: true, status: true, clientTxId: true },
    });
    if (!cur) {
      throw new ReconciliationError('Discrepancy record not found.', 'DISCREPANCY_NOT_FOUND', 404);
    }

    const row = await tx.offlineDiscrepancy.update({
      where: { id: params.id },
      data: {
        agricultureNotes: parsed.data.agricultureNotes,
        agricultureReviewedById: params.userId,
        agricultureReviewedAt: new Date(),
      },
    });

    await tx.offlineDiscrepancyHistory.create({
      data: {
        discrepancyId: cur.id,
        action: 'AGRICULTURE_FINDINGS',
        fromStatus: cur.status,
        toStatus: cur.status,
        actorId: params.userId,
        notes: parsed.data.agricultureNotes,
        evidenceRef: parsed.data.evidenceRef || null,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: params.userId,
        action: 'OFFLINE_DISCREPANCY_AG_FINDINGS',
        entityType: 'OfflineDiscrepancy',
        entityId: cur.id,
        details: JSON.stringify({
          clientTxId: cur.clientTxId,
          statusUnchanged: cur.status,
        }),
        ipAddress: params.ipAddress,
        userAgent: params.userAgent,
      },
    });

    return row;
  });

  return { success: true, discrepancy: updated };
}

export async function reviewDiscrepancy(params: {
  id: string;
  userId: string;
  rawBody: unknown;
  ipAddress?: string;
  userAgent?: string;
  db?: typeof prisma;
}) {
  const db = params.db || prisma;
  const parsed = tradeReviewDiscrepancySchema.safeParse(params.rawBody);
  if (!parsed.success) {
    throw new ReconciliationError(
      parsed.error.issues[0]?.message || 'Invalid review payload.',
      'INVALID_REVIEW_INPUT',
      400
    );
  }

  const { status: nextStatus, reviewNotes, evidenceRef } = parsed.data;

  const updated = await db.$transaction(async (tx) => {
    const lockedRows = await tx.$queryRaw<
      Array<{ id: string; status: DiscrepancyStatus; reportedById: string; clientTxId: string }>
    >`
      SELECT id, status, reportedById, clientTxId
      FROM offline_discrepancies
      WHERE id = ${params.id}
      FOR UPDATE
    `;
    const cur = lockedRows[0];
    if (!cur) {
      throw new ReconciliationError('Discrepancy record not found.', 'DISCREPANCY_NOT_FOUND', 404);
    }

    if (cur.reportedById === params.userId) {
      throw new ReconciliationError(
        'A representative cannot review their own submitted discrepancy report.',
        'SELF_REVIEW_FORBIDDEN',
        403
      );
    }

    if (!isValidDiscrepancyTransition(cur.status, nextStatus)) {
      throw new ReconciliationError(
        `Invalid discrepancy status transition from ${cur.status} to ${nextStatus}.`,
        'INVALID_DISCREPANCY_TRANSITION',
        400
      );
    }

    const cond = await tx.offlineDiscrepancy.updateMany({
      where: { id: params.id, status: cur.status },
      data: {
        status: nextStatus,
        reviewedById: params.userId,
        reviewedAt: new Date(),
        reviewNotes,
        evidenceRef: evidenceRef || null,
      },
    });

    if (cond.count !== 1) {
      throw new ReconciliationError(
        'Discrepancy status changed concurrently. Refresh and retry.',
        'CONCURRENT_STATUS_CHANGE',
        409
      );
    }

    await tx.offlineDiscrepancyHistory.create({
      data: {
        discrepancyId: cur.id,
        action: 'STATUS_CHANGED',
        fromStatus: cur.status,
        toStatus: nextStatus,
        actorId: params.userId,
        notes: reviewNotes,
        evidenceRef: evidenceRef || null,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: params.userId,
        action: 'OFFLINE_DISCREPANCY_REVIEWED',
        entityType: 'OfflineDiscrepancy',
        entityId: cur.id,
        details: JSON.stringify({
          clientTxId: cur.clientTxId,
          fromStatus: cur.status,
          toStatus: nextStatus,
        }),
        ipAddress: params.ipAddress,
        userAgent: params.userAgent,
      },
    });

    return tx.offlineDiscrepancy.findUnique({ where: { id: cur.id } });
  });

  return { success: true, discrepancy: updated };
}
