import { createHash } from 'node:crypto';
import { JsonWebTokenError } from 'jsonwebtoken';
import {
  AllocationStatus,
  AuthStatus,
  CardStatus,
  EligibilityStatus,
  Prisma,
  TransactionStatus,
  UserRole,
  VerificationResult,
} from '@prisma/client';
import {
  DispenseVerificationTokenClaims,
  verifyDispenseVerificationToken,
} from '../config/jwt.js';
import { logAudit } from '../middleware/audit.js';
import { gregorianToEthiopian } from '../utils/ethiopianCalendar.js';
import { isValidDispenseQuantity } from '../utils/dispenseQuantity.js';

const receiptInclude = {
  farmer: { include: { kebele: true } },
  fuelType: true,
  fuelStation: true,
  operator: { select: { id: true, fullName: true, username: true } },
} satisfies Prisma.FuelTransactionInclude;

export type DispenseReceipt = Prisma.FuelTransactionGetPayload<{
  include: typeof receiptInclude;
}>;

export interface DispenseInput {
  authorizationId: string;
  quantityLiters: number;
  notes?: string;
  verificationToken: string;
  operatorId: string;
  stationId: string;
  ipAddress?: string;
}

export type DispenseResult =
  | {
      kind: 'created';
      receipt: DispenseReceipt;
      remainingBalance: number;
      remainingMonthlyAllocation: number;
    }
  | {
      kind: 'replayed';
      transactionId: string;
      remainingBalance: number;
    };

export class DispenseError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly statusCode: number
  ) {
    super(message);
    this.name = 'DispenseError';
  }
}

type DecimalValue = Prisma.Decimal | number | string;

interface LockedStation {
  id: string;
  isActive: boolean;
}

interface LockedOperator {
  id: string;
  isActive: boolean;
  role: UserRole;
  fuelStationId: string | null;
}

interface AuthorizationSnapshot {
  id: string;
  farmerId: string;
  fuelTypeId: string;
  validFrom: Date;
  validTo: Date;
}

interface LockedAuthorization extends AuthorizationSnapshot {
  status: AuthStatus;
  remainingLiters: DecimalValue;
}

interface LockedAllocation {
  id: string;
  status: AllocationStatus;
  remainingLiters: DecimalValue;
}

interface LockedCard {
  id: string;
  status: CardStatus;
  expiresAt: Date | null;
  qrToken: string;
  cardSerialNumber: string;
}

interface LockedVerificationLog {
  id: string;
  fuelStationId: string;
  operatorId: string;
  farmerId: string | null;
  scannedToken: string;
  result: VerificationResult;
}

interface LockedFarmer {
  id: string;
  isActive: boolean;
  eligibilityStatus: EligibilityStatus;
  subCityId: string | null;
  kebeleSubCityId: string | null;
}

interface LockedFuelType {
  id: string;
  isActive: boolean;
  currentPricePerLiter: DecimalValue;
}

interface ExistingIdempotencyRecord {
  id: string;
  fuelAuthorizationId: string;
  quantityLiters: DecimalValue;
  fuelStationId: string;
  operatorId: string;
  farmerId: string;
  fuelTypeId: string;
}

function createReceiptNumber(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const timePart = Date.now().toString().slice(-4);
  const randPart = Math.floor(100 + Math.random() * 900);
  return `TX-${datePart}-${timePart}${randPart}`;
}

export async function dispenseFuelWithinTransaction(
  tx: Prisma.TransactionClient,
  input: DispenseInput,
  now: Date = new Date()
): Promise<DispenseResult> {
  if (!isValidDispenseQuantity(input.quantityLiters)) {
    throw new DispenseError(
      'Quantity must be positive, finite, and have at most 2 decimal places.',
      'INVALID_QUANTITY',
      400
    );
  }

  if (!input.verificationToken) {
    throw new DispenseError('A verified card challenge is required.', 'CARD_VERIFICATION_REQUIRED', 403);
  }

  if (input.notes && /\[DISPENSE:[a-f0-9]{64}\]/i.test(input.notes)) {
    throw new DispenseError('Notes cannot contain a reserved dispensing marker.', 'INVALID_NOTES', 400);
  }

  let claims: DispenseVerificationTokenClaims;
  try {
    claims = verifyDispenseVerificationToken(input.verificationToken);
  } catch (error) {
    if (error instanceof JsonWebTokenError) {
      throw new DispenseError('The card verification challenge is invalid.', 'CARD_VERIFICATION_INVALID', 403);
    }
    throw error;
  }

  if (
    claims.authorizationId !== input.authorizationId ||
    claims.operatorId !== input.operatorId ||
    claims.stationId !== input.stationId
  ) {
    throw new DispenseError(
      'The card verification challenge does not match this authorization, representative, or station.',
      'CARD_VERIFICATION_MISMATCH',
      403
    );
  }

  const [station] = await tx.$queryRaw<LockedStation[]>`
    SELECT id, isActive
    FROM fuel_stations
    WHERE id = ${input.stationId}
    FOR UPDATE
  `;

  if (!station || !station.isActive) {
    throw new DispenseError('Fuel station is inactive or unavailable.', 'STATION_INACTIVE', 403);
  }

  const [operator] = await tx.$queryRaw<LockedOperator[]>`
    SELECT id, isActive, role, fuelStationId
    FROM users
    WHERE id = ${input.operatorId}
    FOR UPDATE
  `;

  if (!operator || !operator.isActive) {
    throw new DispenseError('Station representative account is inactive or unavailable.', 'REPRESENTATIVE_INACTIVE', 403);
  }

  if (operator.role !== UserRole.STATION_ADMIN || operator.fuelStationId !== input.stationId) {
    throw new DispenseError('Representative is not authorized for this fuel station.', 'REPRESENTATIVE_UNAUTHORIZED', 403);
  }

  const [verificationLog] = await tx.$queryRaw<LockedVerificationLog[]>`
    SELECT id, fuelStationId, operatorId, farmerId, scannedToken, result
    FROM verification_logs
    WHERE id = ${claims.verificationLogId}
    FOR UPDATE
  `;

  if (
    !verificationLog ||
    verificationLog.result !== VerificationResult.SUCCESS ||
    verificationLog.fuelStationId !== claims.stationId ||
    verificationLog.operatorId !== claims.operatorId ||
    verificationLog.farmerId !== claims.farmerId
  ) {
    throw new DispenseError(
      'The card verification record is missing or does not match this request.',
      'CARD_VERIFICATION_INVALID',
      403
    );
  }

  const idempotencyMarker = `[DISPENSE:${createHash('sha256').update(claims.jti).digest('hex')}]`;
  const existingTransactions = await tx.$queryRaw<ExistingIdempotencyRecord[]>`
    SELECT id, fuelAuthorizationId, quantityLiters, fuelStationId, operatorId, farmerId, fuelTypeId
    FROM fuel_transactions
    WHERE operatorId = ${input.operatorId}
      AND LOCATE(${idempotencyMarker}, notes) > 0
    ORDER BY createdAt
    LIMIT 2
    FOR UPDATE
  `;

  if (existingTransactions.length > 1) {
    throw new DispenseError(
      'Multiple transactions use the same card verification challenge.',
      'IDEMPOTENCY_RECORD_CONFLICT',
      409
    );
  }

  const [existingTransaction] = existingTransactions;
  if (existingTransaction) {
    const sameRequest =
      existingTransaction.fuelAuthorizationId === claims.authorizationId &&
      Number(existingTransaction.quantityLiters) === input.quantityLiters &&
      existingTransaction.fuelStationId === claims.stationId &&
      existingTransaction.operatorId === claims.operatorId &&
      existingTransaction.farmerId === claims.farmerId &&
      existingTransaction.fuelTypeId === claims.fuelTypeId;

    if (!sameRequest) {
      throw new DispenseError(
        'This card verification challenge was already used for a different dispensing request.',
        'IDEMPOTENCY_KEY_REUSED',
        409
      );
    }

    const [currentAuthorization] = await tx.$queryRaw<Array<{ remainingLiters: DecimalValue }>>`
      SELECT remainingLiters
      FROM fuel_authorizations
      WHERE id = ${claims.authorizationId}
      FOR UPDATE
    `;
    if (!currentAuthorization) {
      throw new DispenseError('Fuel authorization record not found.', 'FUEL_AUTHORIZATION_NOT_FOUND', 404);
    }

    return {
      kind: 'replayed',
      transactionId: existingTransaction.id,
      remainingBalance: Number(currentAuthorization.remainingLiters),
    };
  }

  if (claims.exp <= Math.floor(now.getTime() / 1000)) {
    throw new DispenseError('The card verification challenge has expired. Scan the card again.', 'CARD_VERIFICATION_EXPIRED', 403);
  }

  const tokenValidFrom = new Date(claims.validFrom).getTime();
  const tokenValidTo = new Date(claims.validTo).getTime();
  if (!Number.isFinite(tokenValidFrom) || !Number.isFinite(tokenValidTo)) {
    throw new DispenseError('The card verification challenge is invalid.', 'CARD_VERIFICATION_INVALID', 403);
  }

  const [card] = await tx.$queryRaw<LockedCard[]>`
    SELECT id, status, expiresAt, qrToken, cardSerialNumber
    FROM farmer_cards
    WHERE id = ${claims.cardId}
      AND farmerId = ${claims.farmerId}
    FOR UPDATE
  `;

  if (
    !card ||
    (verificationLog.scannedToken !== card.qrToken &&
      verificationLog.scannedToken !== card.cardSerialNumber)
  ) {
    throw new DispenseError(
      'The card presented during verification does not match this request.',
      'CARD_VERIFICATION_MISMATCH',
      403
    );
  }

  if (card.status !== CardStatus.ACTIVE) {
    throw new DispenseError('The verified farmer card is no longer active.', 'CARD_INACTIVE', 403);
  }

  if (card.expiresAt && card.expiresAt <= now) {
    throw new DispenseError('The verified farmer card has expired.', 'CARD_EXPIRED', 403);
  }

  // Read authorization identity first, then lock quota before authorization to match review's lock order.
  const [authorizationSnapshot] = await tx.$queryRaw<AuthorizationSnapshot[]>`
    SELECT id, farmerId, fuelTypeId, validFrom, validTo
    FROM fuel_authorizations
    WHERE id = ${input.authorizationId}
  `;

  if (!authorizationSnapshot) {
    throw new DispenseError('Fuel authorization record not found.', 'FUEL_AUTHORIZATION_NOT_FOUND', 404);
  }

  const period = gregorianToEthiopian(authorizationSnapshot.validFrom);
  const [allocation] = await tx.$queryRaw<LockedAllocation[]>`
    SELECT id, status, remainingLiters
    FROM monthly_allocations
    WHERE farmerId = ${authorizationSnapshot.farmerId}
      AND fuelTypeId = ${authorizationSnapshot.fuelTypeId}
      AND month = ${period.month}
      AND year = ${period.year}
    FOR UPDATE
  `;

  const [authorization] = await tx.$queryRaw<LockedAuthorization[]>`
    SELECT id, farmerId, fuelTypeId, status, remainingLiters, validFrom, validTo
    FROM fuel_authorizations
    WHERE id = ${input.authorizationId}
    FOR UPDATE
  `;

  if (!authorization) {
    throw new DispenseError('Fuel authorization record not found.', 'FUEL_AUTHORIZATION_NOT_FOUND', 404);
  }

  if (
    authorization.farmerId !== authorizationSnapshot.farmerId ||
    authorization.fuelTypeId !== authorizationSnapshot.fuelTypeId ||
    authorization.validFrom.getTime() !== authorizationSnapshot.validFrom.getTime() ||
    authorization.validTo.getTime() !== authorizationSnapshot.validTo.getTime()
  ) {
    throw new DispenseError(
      'Authorization details changed while dispensing; retry the request.',
      'AUTHORIZATION_CHANGED',
      409
    );
  }

  if (
    authorization.farmerId !== claims.farmerId ||
    authorization.fuelTypeId !== claims.fuelTypeId ||
    authorization.validFrom.toISOString() !== claims.validFrom ||
    authorization.validTo.toISOString() !== claims.validTo
  ) {
    throw new DispenseError(
      'The authorization changed after card verification; scan the card again.',
      'CARD_VERIFICATION_MISMATCH',
      409
    );
  }

  const [farmer] = await tx.$queryRaw<LockedFarmer[]>`
    SELECT f.id, f.isActive, f.eligibilityStatus, f.subCityId,
           k.subCityId AS kebeleSubCityId
    FROM farmers f
    LEFT JOIN kebeles k ON k.id = f.kebeleId
    WHERE f.id = ${authorization.farmerId}
    FOR UPDATE
  `;

  if (!farmer) {
    throw new DispenseError('Farmer record not found.', 'FARMER_NOT_FOUND', 404);
  }

  if (
    farmer.subCityId &&
    farmer.kebeleSubCityId &&
    farmer.subCityId !== farmer.kebeleSubCityId
  ) {
    throw new DispenseError(
      'Farmer Sub-City does not match the Sub-City assigned to the farmer Kebele.',
      'FARMER_SUBCITY_MISMATCH',
      409
    );
  }

  if (!farmer.isActive) {
    throw new DispenseError('Farmer account is inactive.', 'FARMER_INACTIVE', 403);
  }

  if (farmer.eligibilityStatus !== EligibilityStatus.ELIGIBLE) {
    throw new DispenseError('Farmer is not eligible for fuel access.', 'FARMER_NOT_ELIGIBLE', 403);
  }

  const [fuelType] = await tx.$queryRaw<LockedFuelType[]>`
    SELECT id, isActive, currentPricePerLiter
    FROM fuel_types
    WHERE id = ${authorization.fuelTypeId}
    FOR UPDATE
  `;

  if (!fuelType || !fuelType.isActive) {
    throw new DispenseError('Fuel type is not currently authorized.', 'FUEL_TYPE_NOT_AUTHORIZED', 403);
  }

  const subCityId = farmer.subCityId || farmer.kebeleSubCityId;
  if (!subCityId) {
    throw new DispenseError('Farmer is not assigned to a registered Sub-City.', 'SUBCITY_NOT_ASSIGNED', 400);
  }

  const activeAssignments = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT id
    FROM station_sub_city_assignments
    WHERE subCityId = ${subCityId}
      AND fuelStationId = ${input.stationId}
      AND status = 'ACTIVE'
    FOR UPDATE
  `;

  if (activeAssignments.length === 0) {
    throw new DispenseError(
      "This station is not currently authorized to serve the farmer's Sub-City.",
      'STATION_NOT_ALLOCATED',
      403
    );
  }

  if (authorization.status !== AuthStatus.ACTIVE) {
    throw new DispenseError(
      `Authorization status is ${authorization.status}; only active authorizations can be dispensed.`,
      'AUTHORIZATION_NOT_ACTIVE',
      400
    );
  }

  if (authorization.validFrom > now || authorization.validTo < now) {
    throw new DispenseError('Fuel authorization is outside its valid period.', 'AUTHORIZATION_EXPIRED', 400);
  }

  if (!allocation) {
    throw new DispenseError('No monthly allocation exists for this farmer and period.', 'NO_MONTHLY_ALLOCATION', 400);
  }

  if (allocation.status === AllocationStatus.EXHAUSTED || Number(allocation.remainingLiters) <= 0) {
    throw new DispenseError('Monthly allocation is exhausted.', 'MONTHLY_ALLOCATION_EXHAUSTED', 400);
  }

  if (allocation.status !== AllocationStatus.ACTIVE) {
    throw new DispenseError('Monthly allocation is not active.', 'MONTHLY_ALLOCATION_INACTIVE', 400);
  }

  if (Number(authorization.remainingLiters) < input.quantityLiters) {
    throw new DispenseError('Requested quantity exceeds the authorization balance.', 'QUOTA_EXCEEDED', 400);
  }

  if (Number(allocation.remainingLiters) < input.quantityLiters) {
    throw new DispenseError('Requested quantity exceeds the remaining monthly quota.', 'MONTHLY_ALLOCATION_EXCEEDED', 400);
  }

  const authorizationRows = await tx.$executeRaw`
    UPDATE fuel_authorizations
    SET status = CASE WHEN remainingLiters = ${input.quantityLiters} THEN 'EXHAUSTED' ELSE status END,
        remainingLiters = remainingLiters - ${input.quantityLiters},
        consumedLiters = consumedLiters + ${input.quantityLiters}
    WHERE id = ${authorization.id}
      AND status = 'ACTIVE'
      AND remainingLiters >= ${input.quantityLiters}
  `;

  if (authorizationRows !== 1) {
    throw new DispenseError('Authorization balance changed concurrently; retry the request.', 'CONCURRENCY_ERROR', 409);
  }

  const allocationRows = await tx.$executeRaw`
    UPDATE monthly_allocations
    SET status = CASE WHEN remainingLiters = ${input.quantityLiters} THEN 'EXHAUSTED' ELSE status END,
        remainingLiters = remainingLiters - ${input.quantityLiters},
        usedLiters = usedLiters + ${input.quantityLiters}
    WHERE id = ${allocation.id}
      AND status = 'ACTIVE'
      AND remainingLiters >= ${input.quantityLiters}
  `;

  if (allocationRows !== 1) {
    throw new DispenseError('Monthly quota changed concurrently; retry the request.', 'CONCURRENCY_ERROR', 409);
  }

  const unitPrice = Number(fuelType.currentPricePerLiter);
  const remainingBalance = Number(authorization.remainingLiters) - input.quantityLiters;
  const remainingMonthlyAllocation = Number(allocation.remainingLiters) - input.quantityLiters;
  const notes = [input.notes?.trim(), idempotencyMarker].filter(Boolean).join(' ');

  const receipt = await tx.fuelTransaction.create({
    data: {
      receiptNumber: createReceiptNumber(),
      fuelStationId: input.stationId,
      operatorId: input.operatorId,
      farmerId: authorization.farmerId,
      fuelAuthorizationId: authorization.id,
      fuelTypeId: authorization.fuelTypeId,
      quantityLiters: input.quantityLiters,
      pricePerLiter: unitPrice,
      totalAmount: input.quantityLiters * unitPrice,
      transactionDate: now,
      status: TransactionStatus.COMPLETED,
      notes,
    },
    include: receiptInclude,
  });

  await logAudit({
    userId: input.operatorId,
    action: 'FUEL_DISPENSED',
    entityType: 'FuelTransaction',
    entityId: receipt.id,
    details: {
      receiptNumber: receipt.receiptNumber,
      liters: input.quantityLiters,
      farmerId: authorization.farmerId,
      stationId: input.stationId,
      remainingAfter: remainingBalance,
      remainingMonthlyAllocation,
    },
    ipAddress: input.ipAddress,
    tx,
  });

  return {
    kind: 'created',
    receipt,
    remainingBalance,
    remainingMonthlyAllocation,
  };
}
