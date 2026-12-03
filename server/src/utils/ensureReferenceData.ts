import prisma from '../config/db.js';
import { OFFICIAL_SUB_CITIES } from '../config/officialLocations.js';
import { OFFICIAL_STATIONS_MASTER } from '../config/officialStations.js';

export interface ReferenceDataSummary {
  subCitiesCount: number;
  kebelesCount: number;
  stationsCount: number;
  fuelTypesCount: number;
}

let activeSyncPromise: Promise<ReferenceDataSummary> | null = null;

async function upsertRaceSafe<T>(
  findFn: () => Promise<T | null>,
  createFn: () => Promise<T>,
): Promise<T> {
  const existing = await findFn();
  if (existing) return existing;
  try {
    return await createFn();
  } catch (err: any) {
    if (err?.code === 'P2002') {
      const retry = await findFn();
      if (retry) return retry;
    }
    throw err;
  }
}

/**
 * Idempotently ensures official Bahir Dar municipal reference data exists
 * (4 Sub-Cities, 45 Kebeles, 21 Fuel Stations, Diesel & Benzene Fuel Types, Offices).
 *
 * Strictly does NOT create any sample farmers, requests, allocations, transactions, or users.
 */
export function ensureReferenceData(): Promise<ReferenceDataSummary> {
  if (activeSyncPromise) return activeSyncPromise;
  activeSyncPromise = runSync().finally(() => {
    activeSyncPromise = null;
  });
  return activeSyncPromise;
}

async function runSync(): Promise<ReferenceDataSummary> {
  // 1. Ensure municipal offices exist
  const officialOffices = [
    {
      code: 'BD-AGRI',
      name: 'Bahir Dar Agriculture Department',
      nameAmharic: 'ባህር ዳር ግብርና መምሪያ',
      type: 'AGRICULTURE',
    },
    {
      code: 'BD-TRADE',
      name: 'Bahir Dar Trade & Market Development Office',
      nameAmharic: 'ባህር ዳር ንግድና ገበያ ልማት መምሪያ',
      type: 'TRADE',
    },
    {
      code: 'BD-ADMIN',
      name: 'City Administration General Office',
      nameAmharic: 'ባህር ዳር ከተማ አስተዳደር ቢሮ',
      type: 'ADMINISTRATION',
    },
  ];

  for (const office of officialOffices) {
    await upsertRaceSafe(
      () => prisma.office.findUnique({ where: { code: office.code } }),
      () => prisma.office.create({ data: office }),
    );
  }

  // 2. Ensure default basin Location exists
  const defaultLocation = await upsertRaceSafe(
    () => prisma.location.findFirst({ where: { name: 'Bahir Dar Zuria & Lake Basin' } }),
    () =>
      prisma.location.create({
        data: {
          name: 'Bahir Dar Zuria & Lake Basin',
          subCity: 'Bahir Dar Perimeter',
        },
      }),
  );

  // 3. Ensure 4 Official Sub-Cities and 45 Kebeles exist
  for (const scDef of OFFICIAL_SUB_CITIES) {
    const sc = await upsertRaceSafe(
      () => prisma.subCity.findUnique({ where: { code: scDef.code } }),
      () =>
        prisma.subCity.create({
          data: {
            code: scDef.code,
            name: scDef.name,
            nameAmharic: scDef.name,
          },
        }),
    );

    for (const kbDef of scDef.kebeles) {
      await upsertRaceSafe(
        () => prisma.kebele.findUnique({ where: { code: kbDef.code } }),
        () =>
          prisma.kebele.create({
            data: {
              code: kbDef.code,
              name: kbDef.name,
              subCityId: sc.id,
              locationId: defaultLocation.id,
            },
          }),
      );
    }
  }

  // 4. Ensure 21 Official Bahir Dar Fuel Stations exist
  for (const def of OFFICIAL_STATIONS_MASTER) {
    await upsertRaceSafe(
      () => prisma.fuelStation.findUnique({ where: { code: def.assignedCode } }),
      () =>
        prisma.fuelStation.create({
          data: {
            code: def.assignedCode,
            name: def.officialName,
            nameAmharic: def.nameAmharic || null,
            company: def.company || null,
            location: def.location || 'Bahir Dar',
            contactPerson: 'Station Manager',
            phone: '+251 918 000 000',
            licenseNumber: `BD-LIC-${def.assignedCode}`,
            isActive: true,
          },
        }),
    );
  }

  // 5. Ensure Official Fuel Types (Diesel & Benzene) exist
  const officialFuelTypes = [
    {
      code: 'DIESEL',
      name: 'Diesel',
      nameAmharic: 'ናፍጣ',
      unit: 'Liters',
      currentPricePerLiter: 104.5,
      isActive: true,
    },
    {
      code: 'BENZENE',
      name: 'Benzene',
      nameAmharic: 'ቤንዚል',
      unit: 'Liters',
      currentPricePerLiter: 115.2,
      isActive: true,
    },
  ];

  for (const ft of officialFuelTypes) {
    await upsertRaceSafe(
      () => prisma.fuelType.findUnique({ where: { code: ft.code } }),
      () => prisma.fuelType.create({ data: ft }),
    );
  }

  const [subCitiesCount, kebelesCount, stationsCount, fuelTypesCount] = await Promise.all([
    prisma.subCity.count(),
    prisma.kebele.count(),
    prisma.fuelStation.count(),
    prisma.fuelType.count(),
  ]);

  return { subCitiesCount, kebelesCount, stationsCount, fuelTypesCount };
}
