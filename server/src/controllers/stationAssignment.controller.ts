import { Response } from 'express';
import { AssignmentStatus, UserRole } from '@prisma/client';
import { z } from 'zod';
import prisma from '../config/db.js';
import { AuthenticatedRequest } from '../types/auth.js';
import { createStationAllocationSchema, replaceSubCityStationsSchema } from '../validators/stationAllocation.validator.js';
import {
  addSubCityStationAssignment,
  replaceSubCityStationAssignments,
  StationAssignmentError,
} from '../services/stationAssignment.service.js';

const TX_OPTIONS = { maxWait: 10000, timeout: 30000 };

export const getSubCityStationAssignments = async (
  _req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const [subCities, stations] = await Promise.all([
      prisma.subCity.findMany({
        include: {
          stationAssignments: {
            include: {
              fuelStation: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                  nameAmharic: true,
                  location: true,
                  company: true,
                  isActive: true,
                  users: {
                    where: { role: UserRole.STATION_ADMIN },
                    select: { id: true, fullName: true, username: true, isActive: true },
                    orderBy: { createdAt: 'desc' },
                  },
                },
              },
            },
            orderBy: { updatedAt: 'desc' },
          },
        },
        orderBy: { name: 'asc' },
      }),
      prisma.fuelStation.findMany({
        include: {
          users: {
            where: { role: UserRole.STATION_ADMIN },
            select: { id: true, fullName: true, username: true, isActive: true },
            orderBy: { createdAt: 'desc' },
          },
        },
        orderBy: { name: 'asc' },
      }),
    ]);

    const formattedSubCities = subCities.map((subCity) => {
      const activeAssignments = subCity.stationAssignments.filter(
        (assignment) => assignment.status === AssignmentStatus.ACTIVE
      );
      const latestChange = subCity.stationAssignments[0];

      return {
        id: subCity.id,
        code: subCity.code,
        name: subCity.name,
        nameAmharic: subCity.nameAmharic,
        stationCount: activeAssignments.length,
        stations: activeAssignments.map((assignment) => ({
          assignmentId: assignment.id,
          status: assignment.status,
          assignedAt: assignment.assignedAt,
          updatedAt: assignment.updatedAt,
          station: {
            id: assignment.fuelStation.id,
            code: assignment.fuelStation.code,
            name: assignment.fuelStation.name,
            nameAmharic: assignment.fuelStation.nameAmharic,
            location: assignment.fuelStation.location,
            company: assignment.fuelStation.company,
            isActive: assignment.fuelStation.isActive,
            activeRepresentative:
              assignment.fuelStation.users.find((user) => user.isActive) || null,
          },
        })),
        lastUpdatedAt: latestChange?.updatedAt || null,
      };
    });

    const formattedStations = stations.map((station) => ({
      id: station.id,
      code: station.code,
      name: station.name,
      nameAmharic: station.nameAmharic,
      location: station.location,
      company: station.company,
      isActive: station.isActive,
      activeRepresentative: station.users.find((user) => user.isActive) || null,
    }));

    res.json({
      success: true,
      metrics: {
        totalSubCities: formattedSubCities.length,
        totalFuelStations: formattedStations.length,
        activeStationAssignments: formattedSubCities.reduce(
          (total, subCity) => total + subCity.stationCount,
          0
        ),
        subCitiesWithoutAssignedStation: formattedSubCities.filter(
          (subCity) => subCity.stationCount === 0
        ).length,
      },
      subCities: formattedSubCities,
      stations: formattedStations,
    });
  } catch (error) {
    console.error('Failed to retrieve Sub-City station assignments:', error);
    res.status(500).json({ success: false, message: 'Failed to retrieve station assignments.' });
  }
};

export const replaceSubCityStationList = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  const subCityId = z.string().uuid().safeParse(req.params.subCityId);
  const body = replaceSubCityStationsSchema.safeParse(req.body);
  if (!subCityId.success || !body.success) {
    res.status(400).json({
      success: false,
      code: 'INVALID_ASSIGNMENT_REQUEST',
      message: !subCityId.success
        ? 'A valid Sub-City ID is required.'
        : body.error?.issues[0]?.message || 'Invalid station assignment list.',
    });
    return;
  }

  try {
    const result = await prisma.$transaction(
      (tx) =>
        replaceSubCityStationAssignments(tx, {
          subCityId: subCityId.data,
          fuelStationIds: body.data.fuelStationIds,
          actorId: req.user!.userId,
          ipAddress: req.ip,
        }),
      TX_OPTIONS
    );

    res.json({
      success: true,
      message: result.changed
        ? `Station assignments for ${result.subCity.name} were saved.`
        : `No assignment changes were needed for ${result.subCity.name}.`,
      result,
    });
  } catch (error) {
    if (error instanceof StationAssignmentError) {
      res.status(error.statusCode).json({ success: false, code: error.code, message: error.message });
      return;
    }
    console.error('Failed to save Sub-City station assignments:', error);
    res.status(500).json({ success: false, message: 'Failed to save station assignments.' });
  }
};

export const addSubCityStation = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  const body = createStationAllocationSchema.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({
      success: false,
      code: 'INVALID_ASSIGNMENT_REQUEST',
      message: body.error.issues[0]?.message || 'Invalid station assignment.',
    });
    return;
  }

  try {
    const result = await prisma.$transaction(
      (tx) =>
        addSubCityStationAssignment(tx, {
          subCityId: body.data.subCityId,
          addFuelStationId: body.data.fuelStationId,
          actorId: req.user!.userId,
          ipAddress: req.ip,
          notes: body.data.notes,
        }),
      TX_OPTIONS
    );
    res.status(result.changed ? 201 : 200).json({
      success: true,
      message: result.changed
        ? `Station added to ${result.subCity.name}.`
        : `Station is already assigned to ${result.subCity.name}.`,
      result,
    });
  } catch (error) {
    if (error instanceof StationAssignmentError) {
      res.status(error.statusCode).json({ success: false, code: error.code, message: error.message });
      return;
    }
    console.error('Failed to add station to Sub-City:', error);
    res.status(500).json({ success: false, message: 'Failed to add station assignment.' });
  }
};
