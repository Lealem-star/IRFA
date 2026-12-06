import { AssignmentStatus, Prisma } from '@prisma/client';
import { logAudit } from '../middleware/audit.js';

type AssignmentStatusValue = 'ACTIVE' | 'REVOKED' | 'TRANSFERRED';

interface AssignmentRow {
  id: string;
  fuelStationId: string;
  status: AssignmentStatusValue;
}

interface StationRow {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
}

interface StationSummary {
  id: string;
  code: string;
  name: string;
}

interface ReconcileInput {
  subCityId: string;
  actorId: string;
  ipAddress?: string;
  fuelStationIds?: string[];
  addFuelStationId?: string;
  removeFuelStationId?: string;
  notes?: string | null;
}

export interface ReconciledSubCityAssignments {
  subCity: { id: string; code: string; name: string };
  changed: boolean;
  addedStations: StationSummary[];
  removedStations: StationSummary[];
  previousStationList: StationSummary[];
  newStationList: StationSummary[];
}

export class StationAssignmentError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly statusCode: number
  ) {
    super(message);
    this.name = 'StationAssignmentError';
  }
}

async function reconcileSubCityAssignments(
  tx: Prisma.TransactionClient,
  input: ReconcileInput
): Promise<ReconciledSubCityAssignments> {
  if (input.fuelStationIds && new Set(input.fuelStationIds).size !== input.fuelStationIds.length) {
    throw new StationAssignmentError(
      'Duplicate fuel station IDs are not allowed.',
      'DUPLICATE_STATIONS',
      400
    );
  }

  const [subCity] = await tx.$queryRaw<Array<{ id: string; code: string; name: string }>>`
    SELECT id, code, name
    FROM sub_cities
    WHERE id = ${input.subCityId}
    FOR UPDATE
  `;

  if (!subCity) {
    throw new StationAssignmentError('Sub-City not found.', 'SUBCITY_NOT_FOUND', 404);
  }

  await tx.$queryRaw<Array<{ id: string }>>`
    SELECT id
    FROM station_sub_city_assignments
    WHERE subCityId = ${input.subCityId}
    FOR UPDATE
  `;

  const currentAssignments = await tx.stationSubCityAssignment.findMany({
    where: { subCityId: input.subCityId },
    select: { id: true, fuelStationId: true, status: true },
  });
  const currentActiveIds = currentAssignments
    .filter((assignment) => assignment.status === AssignmentStatus.ACTIVE)
    .map((assignment) => assignment.fuelStationId);
  const requestedIds = input.fuelStationIds
    ? [...input.fuelStationIds]
    : input.addFuelStationId
      ? [...currentActiveIds, input.addFuelStationId]
      : currentActiveIds.filter((id) => id !== input.removeFuelStationId);
  const targetIds = [...new Set(requestedIds)];
  const stationIdsToLock = [...new Set([
    ...currentAssignments.map((assignment) => assignment.fuelStationId),
    ...targetIds,
  ])].sort();

  let stations: StationRow[] = [];
  if (stationIdsToLock.length > 0) {
    await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id
      FROM fuel_stations
      WHERE id IN (${Prisma.join(stationIdsToLock)})
      ORDER BY id
      FOR UPDATE
    `;
    stations = await tx.fuelStation.findMany({
      where: { id: { in: stationIdsToLock } },
      select: { id: true, code: true, name: true, isActive: true },
    });
  }

  const stationById = new Map(stations.map((station) => [station.id, station]));
  const missingIds = targetIds.filter((id) => !stationById.has(id));
  if (missingIds.length > 0) {
    throw new StationAssignmentError(
      'One or more selected fuel stations do not exist.',
      'STATION_NOT_FOUND',
      404
    );
  }

  const currentActiveSet = new Set(currentActiveIds);
  const inactiveNewStations = targetIds
    .filter((id) => !currentActiveSet.has(id))
    .map((id) => stationById.get(id)!)
    .filter((station) => !station.isActive);
  if (inactiveNewStations.length > 0) {
    throw new StationAssignmentError(
      `Inactive fuel stations cannot be newly assigned: ${inactiveNewStations.map((station) => station.name).join(', ')}.`,
      'STATION_INACTIVE',
      400
    );
  }

  const currentByStationId = new Map(
    currentAssignments.map((assignment) => [assignment.fuelStationId, assignment])
  );
  const previousStationList = currentActiveIds
    .map((id) => stationById.get(id))
    .filter((station): station is StationRow => Boolean(station))
    .map(({ id, code, name }) => ({ id, code, name }));
  const targetSet = new Set(targetIds);
  const removedIds = currentActiveIds.filter((id) => !targetSet.has(id));
  const addedIds = targetIds.filter((id) => !currentActiveSet.has(id));

  for (const stationId of removedIds) {
    const assignment = currentByStationId.get(stationId);
    if (assignment) {
      await tx.stationSubCityAssignment.update({
        where: { id: assignment.id },
        data: { status: AssignmentStatus.REVOKED },
      });
    }
  }

  for (const stationId of addedIds) {
    const existing = currentByStationId.get(stationId);
    if (existing) {
      await tx.stationSubCityAssignment.update({
        where: { id: existing.id },
        data: {
          status: AssignmentStatus.ACTIVE,
          assignedById: input.actorId,
          assignedAt: new Date(),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
        },
      });
    } else {
      await tx.stationSubCityAssignment.create({
        data: {
          subCityId: input.subCityId,
          fuelStationId: stationId,
          assignedById: input.actorId,
          status: AssignmentStatus.ACTIVE,
          notes: input.notes ?? null,
        },
      });
    }
  }

  const stationSummary = (id: string): StationSummary => {
    const station = stationById.get(id);
    if (!station) {
      throw new StationAssignmentError('Fuel station record disappeared during update.', 'STATION_NOT_FOUND', 404);
    }
    return { id: station.id, code: station.code, name: station.name };
  };
  const addedStations = addedIds.map(stationSummary);
  const removedStations = removedIds.map(stationSummary);
  const newStationList = targetIds.map(stationSummary);
  const changed = addedIds.length > 0 || removedIds.length > 0;

  if (changed) {
    const changedAt = new Date();
    await logAudit({
      userId: input.actorId,
      action: 'UPDATE_SUBCITY_STATION_ASSIGNMENTS',
      entityType: 'SubCityStationAssignments',
      entityId: subCity.id,
      details: {
        actorId: input.actorId,
        changedAt: changedAt.toISOString(),
        subCity: { id: subCity.id, code: subCity.code, name: subCity.name },
        addedStations,
        removedStations,
        previousStationList,
        newStationList,
      },
      ipAddress: input.ipAddress,
      tx,
    });
  }

  return {
    subCity,
    changed,
    addedStations,
    removedStations,
    previousStationList,
    newStationList,
  };
}

export function replaceSubCityStationAssignments(
  tx: Prisma.TransactionClient,
  input: Required<Pick<ReconcileInput, 'subCityId' | 'actorId' | 'fuelStationIds'>> & Pick<ReconcileInput, 'ipAddress'>
): Promise<ReconciledSubCityAssignments> {
  return reconcileSubCityAssignments(tx, input);
}

export function addSubCityStationAssignment(
  tx: Prisma.TransactionClient,
  input: Required<Pick<ReconcileInput, 'subCityId' | 'actorId' | 'addFuelStationId'>> &
    Pick<ReconcileInput, 'ipAddress' | 'notes'>
): Promise<ReconciledSubCityAssignments> {
  return reconcileSubCityAssignments(tx, input);
}

export function removeSubCityStationAssignment(
  tx: Prisma.TransactionClient,
  input: Required<Pick<ReconcileInput, 'subCityId' | 'actorId' | 'removeFuelStationId'>> &
    Pick<ReconcileInput, 'ipAddress'>
): Promise<ReconciledSubCityAssignments> {
  return reconcileSubCityAssignments(tx, input);
}
