import { AllocationSnapshot, BuilderSubCity, FuelRequest } from '../types';

export interface RequirementSummary {
  farmerCount: number;
  dieselLiters: number;
  benzeneLiters: number;
  totalLiters: number;
}

export interface RequirementFarmer {
  id: string;
  farmerId: string;
  farmerName: string;
  farmerCode: string;
  fuelTypeName: string;
  quotaLiters: number;
  assignedStation: string;
}

export interface RequirementKebele extends RequirementSummary {
  id: string;
  name: string;
  farmers: RequirementFarmer[];
}

export interface RequirementSubCity extends RequirementSummary {
  id: string;
  name: string;
  kebeles: RequirementKebele[];
}

const isBenzene = (name: string): boolean => name.toLowerCase().includes('benz');

export function getRequirementSummary(
  request: FuelRequest,
  snapshot?: AllocationSnapshot | null,
): RequirementSummary {
  const items = request.items || [];
  if (items.length > 0) {
    const dieselLiters = items
      .filter((item) => !isBenzene(item.fuelType?.name || item.fuelType?.code || ''))
      .reduce((sum, item) => sum + Number(item.requestedLiters), 0);
    const benzeneLiters = items
      .filter((item) => isBenzene(item.fuelType?.name || item.fuelType?.code || ''))
      .reduce((sum, item) => sum + Number(item.requestedLiters), 0);

    return {
      farmerCount: request.totalFarmersCount,
      dieselLiters,
      benzeneLiters,
      totalLiters: dieselLiters + benzeneLiters,
    };
  }

  const dieselLiters = Number(snapshot?.summary.dieselLitersRequested || 0);
  const benzeneLiters = Number(snapshot?.summary.benzeneLitersRequested || 0);
  const totalLiters = dieselLiters + benzeneLiters || Number(request.totalLitersRequested);
  return {
    farmerCount: request.totalFarmersCount || Number(snapshot?.summary.totalFarmers || 0),
    dieselLiters,
    benzeneLiters,
    totalLiters,
  };
}

export function getRequestHierarchy(
  request: FuelRequest,
  snapshot?: AllocationSnapshot | null,
): RequirementSubCity[] {
  const subCities = new Map<string, RequirementSubCity>();
  const rosterByFarmer = new Map(
    (snapshot?.farmerRoster || []).map((farmer) => [farmer.farmerId, farmer]),
  );

  for (const item of request.items || []) {
    const farmer = item.farmer;
    if (!farmer) continue;

    const subCityId = farmer.subCityId || farmer.kebele?.subCityId || 'unknown-sub-city';
    const subCityName =
      farmer.subCity?.name || farmer.kebele?.subCity?.name || 'Unknown Sub-City';
    const kebeleId = farmer.kebeleId || 'unknown-kebele';
    const kebeleName = farmer.kebele?.name || 'Unknown Kebele';
    const liters = Number(item.requestedLiters);
    const fuelTypeName = item.fuelType?.name || item.fuelType?.code || 'Fuel';
    const benzene = isBenzene(fuelTypeName);

    let subCity = subCities.get(subCityId);
    if (!subCity) {
      subCity = {
        id: subCityId,
        name: subCityName,
        farmerCount: 0,
        dieselLiters: 0,
        benzeneLiters: 0,
        totalLiters: 0,
        kebeles: [],
      };
      subCities.set(subCityId, subCity);
    }

    let kebele = subCity.kebeles.find((entry) => entry.id === kebeleId);
    if (!kebele) {
      kebele = {
        id: kebeleId,
        name: kebeleName,
        farmerCount: 0,
        dieselLiters: 0,
        benzeneLiters: 0,
        totalLiters: 0,
        farmers: [],
      };
      subCity.kebeles.push(kebele);
    }

    const rosterEntry = rosterByFarmer.get(farmer.id);
    const assignedStation =
      item.authorization?.assignments?.[0]?.fuelStation?.name ||
      rosterEntry?.assignedStation?.name ||
      'Pending Trade assignment';
    const farmerRow: RequirementFarmer = {
      id: item.id,
      farmerId: farmer.id,
      farmerName: farmer.fullName,
      farmerCode: farmer.farmerCode,
      fuelTypeName,
      quotaLiters: liters,
      assignedStation,
    };

    kebele.farmers.push(farmerRow);
    kebele.farmerCount = new Set(kebele.farmers.map((entry) => entry.farmerCode)).size;
    subCity.farmerCount = new Set(
      subCity.kebeles.flatMap((entry) => entry.farmers.map((farmerEntry) => farmerEntry.farmerCode)),
    ).size;
    kebele.totalLiters += liters;
    subCity.totalLiters += liters;
    if (benzene) {
      kebele.benzeneLiters += liters;
      subCity.benzeneLiters += liters;
    } else {
      kebele.dieselLiters += liters;
      subCity.dieselLiters += liters;
    }
  }

  return Array.from(subCities.values());
}

export function getBuilderHierarchy(subCities: BuilderSubCity[]): RequirementSubCity[] {
  return subCities
    .filter((subCity) => subCity.totalFarmers > 0)
    .map((subCity) => ({
      id: subCity.id,
      name: subCity.name,
      farmerCount: subCity.totalFarmers,
      dieselLiters: subCity.dieselLiters,
      benzeneLiters: subCity.benzeneLiters,
      totalLiters: subCity.totalLiters,
      kebeles: subCity.kebeles
        .filter((kebele) => kebele.totalFarmers > 0)
        .map((kebele) => ({
          id: kebele.id,
          name: kebele.name,
          farmerCount: kebele.totalFarmers,
          dieselLiters: kebele.dieselLiters,
          benzeneLiters: kebele.benzeneLiters,
          totalLiters: kebele.totalLiters,
          farmers: kebele.farmers.map((farmer) => ({
            id: farmer.id,
            farmerId: farmer.farmerId || farmer.id.split('__')[0],
            farmerName: farmer.fullName,
            farmerCode: farmer.farmerCode,
            fuelTypeName: farmer.fuelTypeName,
            quotaLiters: farmer.monthlyQuota,
            assignedStation: farmer.assignedStation?.name || 'Pending Trade assignment',
          })),
        })),
    }));
}

export function summarizeSelectedFarmers(
  subCities: RequirementSubCity[],
  excludedFarmerIds: Set<string>,
): RequirementSummary {
  const includedFarmerIds = new Set<string>();
  let dieselLiters = 0;
  let benzeneLiters = 0;

  for (const sc of subCities) {
    for (const kb of sc.kebeles) {
      for (const f of kb.farmers) {
        if (excludedFarmerIds.has(f.farmerId)) continue;
        includedFarmerIds.add(f.farmerId);
        if (isBenzene(f.fuelTypeName)) {
          benzeneLiters += f.quotaLiters;
        } else {
          dieselLiters += f.quotaLiters;
        }
      }
    }
  }

  return {
    farmerCount: includedFarmerIds.size,
    dieselLiters,
    benzeneLiters,
    totalLiters: dieselLiters + benzeneLiters,
  };
}
