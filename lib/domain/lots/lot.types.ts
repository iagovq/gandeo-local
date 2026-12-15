export const lotPurposes = ['fattening', 'breeding', 'sales', 'quarantine', 'pasture', 'other'] as const;
export const lotStatuses = ['active', 'archived'] as const;
export const lotManagementFamilies = ['location', 'commercial', 'other'] as const;

export type LotPurpose = (typeof lotPurposes)[number];
export type LotStatus = (typeof lotStatuses)[number];
export type LotManagementFamily = (typeof lotManagementFamilies)[number];

export interface Lot {
  id: string;
  farmId: string;
  name: string;
  purpose: LotPurpose;
  managementFamily: LotManagementFamily;
  description: string | null;
  status: LotStatus;
  activeAnimalCount?: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateLotInput {
  farmId: string;
  name: string;
  purpose?: string | null;
  managementFamily?: string | null;
  description?: string | null;
}

export interface UpdateLotInput extends CreateLotInput {
  lotId: string;
  status?: string | null;
}

export interface ActiveLotMembership {
  id: string;
  farmId: string;
  lotId: string;
  animalId: string;
  joinedAt: string;
  lotName: string;
  lotPurpose: LotPurpose;
  lotManagementFamily: LotManagementFamily;
}
