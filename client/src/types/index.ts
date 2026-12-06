export type UserRole =
  | 'AGRICULTURE_OFFICE'
  | 'TRADE_OFFICE'
  | 'STATION_ADMIN'
  | 'SYSTEM_ADMIN';

export type Language = 'en' | 'am';

export type EligibilityStatus = 'ELIGIBLE' | 'UNDER_REVIEW' | 'SUSPENDED' | 'INELIGIBLE';

export type CardStatus = 'ACTIVE' | 'PENDING' | 'LOST' | 'DEACTIVATED';

export type RequestStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'APPROVED'
  | 'PARTIALLY_APPROVED'
  | 'REJECTED'
  | 'RETURNED';

export type AuthStatus = 'ACTIVE' | 'EXHAUSTED' | 'EXPIRED' | 'REVOKED';

export interface User {
  id: string;
  username: string;
  email?: string | null;
  fullName: string;
  avatarUrl?: string | null;
  role: UserRole;
  language?: Language;
  officeId?: string | null;
  office?: {
    id: string;
    name: string;
    code: string;
    type: string;
  } | null;
  fuelStationId?: string | null;
  fuelStation?: {
    id: string;
    name: string;
    code: string;
  } | null;
}

export interface SubCity {
  id: string;
  code: string;
  name: string;
  nameAmharic?: string | null;
  kebeles?: Kebele[];
}

export interface Kebele {
  id: string;
  name: string;
  code: string;
  subCityId?: string | null;
  subCity?: SubCity;
  locationId?: string | null;
  location?: {
    id: string;
    name: string;
    subCity: string;
  };
}

export interface FuelType {
  id: string;
  name: string;
  nameAmharic?: string | null;
  code: string;
  unit: string;
  currentPricePerLiter: number | string;
  isActive: boolean;
}

export interface FuelStation {
  id: string;
  code: string;
  name: string;
  location: string;
  contactPerson?: string | null;
  phone?: string | null;
  licenseNumber?: string | null;
  isActive: boolean;
  _count?: {
    assignments: number;
    transactions: number;
  };
}

export interface FarmerIrrigationProfile {
  id: string;
  landSizeHectares: number | string;
  waterSource: string;
  waterSourceDetail?: string | null;
  pumpFuelType: string;
  pumpHorsepower?: string | null;
  pumpModel?: string | null;
  primaryCrops?: string | null;
  declaredFuelLiters?: number | string | null;
  declaredDieselLiters?: number | string | null;
  declaredBenzeneLiters?: number | string | null;
  irrigationSeason?: string | null;
}

export interface FarmerCard {
  id: string;
  cardSerialNumber: string;
  qrToken: string;
  status: CardStatus;
  issuedAt: string;
  expiresAt?: string | null;
  deactivatedAt?: string | null;
  deactivationReason?: string | null;
}

export interface Farmer {
  id: string;
  farmerCode: string;
  fullName: string;
  gender?: string | null;
  phone: string;
  nationalId?: string | null;
  photoUrl?: string | null;
  subCityId?: string | null;
  subCity?: SubCity;
  kebeleId: string;
  kebele: Kebele;
  declaredFuelLiters?: number | string | null;
  declaredDieselLiters?: number | string | null;
  declaredBenzeneLiters?: number | string | null;
  eligibilityStatus: EligibilityStatus;
  isActive: boolean;
  suspensionReason?: string | null;
  irrigationProfile?: FarmerIrrigationProfile | null;
  cards?: FarmerCard[];
  allocations?: MonthlyAllocation[];
  createdAt: string;
}

export interface MonthlyAllocation {
  id: string;
  farmerId: string;
  farmer?: Farmer;
  fuelTypeId: string;
  fuelType?: FuelType;
  month: number;
  year: number;
  allocatedLiters: number | string;
  usedLiters: number | string;
  remainingLiters: number | string;
  status: string;
  notes?: string | null;
  createdAt: string;
}

export interface FuelRequestItem {
  id: string;
  fuelRequestId: string;
  farmerId: string;
  farmer: Farmer;
  fuelTypeId: string;
  fuelType: FuelType;
  requestedLiters: number | string;
  approvedLiters: number | string;
  itemStatus: string;
  remarks?: string | null;
  authorization?: any;
}

export interface FuelRequestHistory {
  id: string;
  fuelRequestId: string;
  action: string;
  fromStatus?: RequestStatus | null;
  toStatus: RequestStatus;
  actorId: string;
  actor: {
    id: string;
    fullName: string;
    username: string;
    role: string;
  };
  feedback?: string | null;
  snapshotData?: string | null;
  createdAt: string;
}

export interface FuelRequest {
  id: string;
  requestNumber: string;
  periodMonth: number;
  periodYear: number;
  title: string;
  totalFarmersCount: number;
  totalLitersRequested: number | string;
  totalLitersApproved: number | string;
  status: RequestStatus;
  submittedBy: {
    id: string;
    fullName: string;
    username: string;
    role?: string;
  };
  submittedAt: string;
  createdAt?: string;
  reviewedBy?: {
    id: string;
    fullName: string;
    username: string;
    role?: string;
  } | null;
  reviewedAt?: string | null;
  reviewRemarks?: string | null;
  items?: FuelRequestItem[];
  history?: FuelRequestHistory[];
  snapshot?: AllocationSnapshot | null;
}

export interface BuilderFarmer {
  id: string;
  farmerId?: string;
  farmerCode: string;
  fullName: string;
  phone: string;
  nationalId?: string | null;
  kebeleId: string;
  kebeleName: string;
  subCityId: string;
  subCityName: string;
  subCityNameAmharic?: string | null;
  primaryCrop: string;
  landSizeHectares: number;
  pumpFuelType: string;
  pumpHorsepower?: string | null;
  pumpModel?: string | null;
  fuelTypeId: string;
  fuelTypeName: string;
  fuelTypeCode: string;
  monthlyQuota: number;
  assignedStation: {
    id: string;
    code: string;
    name: string;
    location: string;
  } | null;
  isAlreadySubmitted: boolean;
}

export interface BuilderKebele {
  id: string;
  code: string;
  name: string;
  subCityId: string;
  subCityName: string;
  farmers: BuilderFarmer[];
  totalFarmers: number;
  totalLiters: number;
  dieselLiters: number;
  benzeneLiters: number;
}

export interface BuilderSubCity {
  id: string;
  code: string;
  name: string;
  nameAmharic?: string | null;
  primaryStation: {
    id: string;
    code: string;
    name: string;
    location: string;
  } | null;
  kebeles: BuilderKebele[];
  totalFarmers: number;
  totalLiters: number;
  dieselLiters: number;
  benzeneLiters: number;
}

export interface AllocationSnapshot {
  submissionTimestamp: string;
  periodMonth: number;
  periodYear: number;
  periodName: string;
  title: string;
  submittedBy: {
    id: string;
    fullName: string;
    role: string;
  };
  summary: {
    totalFarmers: number;
    totalLitersRequested: number;
    dieselLitersRequested?: number;
    benzeneLitersRequested?: number;
    totalLitersApproved?: number;
    subCityCount: number;
    stationCount: number;
  };
  administrativeBreakdown: Array<{
    subCityId: string;
    subCityName: string;
    subCityNameAmharic?: string | null;
    farmerCount: number;
    dieselLiters: number;
    benzeneLiters: number;
    totalLiters: number;
    kebeles: Array<{
      kebeleId?: string;
      kebeleName: string;
      farmerCount: number;
      dieselLiters: number;
      benzeneLiters: number;
      totalLiters: number;
    }>;
  }>;
  stationDistribution: Array<{
    stationId: string;
    stationName: string;
    stationCode: string;
    location: string;
    farmerCount: number;
    dieselLiters: number;
    benzeneLiters: number;
    totalLiters: number;
  }>;
  farmerRoster?: Array<{
    farmerId: string;
    farmerCode: string;
    fullName: string;
    subCity: string;
    kebele: string;
    crop: string;
    farmSizeHa: number;
    fuelType: string;
    quotaLiters: number;
    assignedStation: { id: string; code: string; name: string } | null;
  }>;
}

export interface FuelAuthorization {
  id: string;
  authCode: string;
  fuelRequestId: string;
  fuelRequest?: {
    requestNumber: string;
    periodMonth: number;
    periodYear: number;
  };
  farmerId: string;
  farmer: Farmer;
  fuelTypeId: string;
  fuelType: FuelType;
  authorizedLiters: number | string;
  consumedLiters: number | string;
  remainingLiters: number | string;
  validFrom: string;
  validTo: string;
  status: AuthStatus;
  remarks?: string | null;
  assignments?: {
    id: string;
    fuelStationId: string;
    fuelStation: FuelStation;
    status: string;
  }[];
}

export interface FuelTransaction {
  id: string;
  receiptNumber: string;
  fuelStationId: string;
  fuelStation: FuelStation;
  operatorId: string;
  operator: {
    fullName: string;
    username: string;
  };
  farmerId: string;
  farmer: Farmer;
  fuelAuthorizationId: string;
  fuelTypeId: string;
  fuelType: FuelType;
  quantityLiters: number | string;
  pricePerLiter: number | string;
  totalAmount: number | string;
  transactionDate: string;
  status: string;
  notes?: string | null;
}

export interface VerificationAuthorizationSummary {
  id: string;
  authCode: string;
  fuelType: string;
  fuelTypeCode: string;
  pricePerLiter: number | string;
  authorizedLiters: number | string;
  consumedLiters: number | string;
  remainingLiters: number | string;
  monthlyRemainingLiters: number | string;
  validFrom: string;
  validTo: string;
  stationName: string;
  stationCode?: string;
  verificationToken: string;
}

export interface VerificationResultData {
  farmer: {
    id: string;
    farmerCode: string;
    fullName: string;
    phone: string;
    photoUrl?: string | null;
    kebele: string;
    subCity: string;
    landSize: number | string;
    waterSource: string;
    pumpFuelType: string;
    pumpHorsepower?: string | null;
  };
  authorization: VerificationAuthorizationSummary;
  availableAuthorizations?: VerificationAuthorizationSummary[];
}

export interface AuditLog {
  id: string;
  userId?: string | null;
  user?: {
    username: string;
    fullName: string;
    role: string;
  } | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  details?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  createdAt: string;
}

export interface SystemSetting {
  id: string;
  key: string;
  value: string;
  category: string;
  description?: string | null;
}
