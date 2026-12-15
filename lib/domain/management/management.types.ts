import type { Animal } from '@/lib/domain/animals/animal.types';
import type { LotManagementFamily, LotPurpose } from '@/lib/domain/lots/lot.types';
import type { FeedProductCategory } from '@/lib/domain/feed/feed.types';

export type ManagementLot = {
  id: string;
  name: string;
  purpose: LotPurpose;
  managementFamily: LotManagementFamily;
  status: 'active' | 'archived';
};

export type ManagementMembership = {
  id: string;
  animalId: string;
  lotId: string;
  joinedDate: string;
  leftDateExclusive: string | null;
};

export type ManagementRotation = {
  id: string;
  pastureId: string;
  pastureName: string;
  lotId: string;
  startDate: string;
  endDate: string | null;
};

export type ManagementPasture = {
  id: string;
  name: string;
};

export type ManagementFeedLine = {
  productId: string;
  productName: string;
  category: FeedProductCategory;
  quantityKgPerDay: number | null;
  frequency: 'daily' | 'weekly' | 'as_needed' | 'one_off';
  quantityScope: 'animal' | 'lot' | 'intake';
};

export type ManagementFeedPlan = {
  id: string;
  name: string;
  lines: ManagementFeedLine[];
};

export type ManagementLotFeedAssignment = {
  lotId: string;
  feedPlanId: string;
  startDate: string;
  endDate: string | null;
};

export type ManagementAnimalFeedAssignment = {
  animalId: string;
  feedPlanId: string;
  startDate: string;
  endDate: string | null;
};

export type ManagementFeedOverride = {
  animalId: string;
  productId: string;
  productName: string;
  category: FeedProductCategory;
  startDate: string;
  endDate: string | null;
  quantityKgPerDay: number;
};

export type ManagementFeedRecord = {
  animalId: string;
  productId: string | null;
  productName: string | null;
  category: FeedProductCategory | null;
  recordDate: string;
};

export type ManagementFeedMovement = {
  productId: string;
  type: 'in' | 'out' | 'adjustment';
  quantityKg: number;
  movementDate: string;
  unitCostEur: number | null;
  transactionTotalEur: number | null;
};

export type ManagementSireExposure = {
  id: string;
  lotId: string;
  sireId: string | null;
  sireLabel: string;
  startDate: string;
  endDate: string | null;
  certainty: 'observed' | 'possible' | 'unknown';
  notes: string | null;
};

export type ManagementTimelineEntry = {
  id: string;
  type: 'lot' | 'pasture' | 'feed' | 'sire';
  startDate: string;
  endDate: string | null;
  title: string;
  detail: string | null;
  certainty: 'observed' | 'possible' | 'unknown' | null;
};

export type ManagementPossibleSire = {
  sireId: string | null;
  label: string;
  certainty: ManagementSireExposure['certainty'];
  startDate: string;
  endDate: string | null;
};

export type ManagementAnimalStats = {
  animalId: string;
  label: string;
  currentLotNames: string[];
  daysObserved: number;
  daysPasture: number;
  daysPastureOnly: number;
  daysSilo: number;
  daysHay: number;
  daysConcentrate: number;
  daysOtherFeed: number;
  estimatedFeedCostEur: number;
  possibleSires: ManagementPossibleSire[];
  timeline: ManagementTimelineEntry[];
};

export type ManagementAnnualStats = {
  year: number;
  animalsWithData: number;
  animalDaysObserved: number;
  animalDaysPasture: number;
  animalDaysPastureOnly: number;
  animalDaysSilo: number;
  animalDaysHay: number;
  animalDaysConcentrate: number;
  estimatedFeedCostEur: number;
};

export type ManagementLotSnapshot = {
  lot: ManagementLot;
  animalCount: number;
  animalIds: string[];
  currentPastureName: string | null;
  currentFeedPlanNames: string[];
  currentFeedCategories: FeedProductCategory[];
  currentSireNames: string[];
};

export type ManagementAlertPreferences = {
  enabled: boolean;
  lotChanges: boolean;
  incompleteData: boolean;
  annualReview: boolean;
};

export type ManagementAlertKind = 'lotChanges' | 'incompleteData' | 'annualReview';

export type ManagementAttention = {
  kind: 'incomplete' | 'review';
  animalIds: string[];
  lotIds: string[];
  count: number;
  title: string;
  detail: string;
};

export type ManagementOverview = {
  year: number;
  lots: ManagementLot[];
  pastures: ManagementPasture[];
  rotations: ManagementRotation[];
  lotSnapshots: ManagementLotSnapshot[];
  animals: Pick<ManagementSourceData['animals'][number], 'id' | 'earTag' | 'name' | 'sex' | 'status'>[];
  animalStats: ManagementAnimalStats[];
  annual: ManagementAnnualStats[];
  attention: ManagementAttention[];
  preferences: ManagementAlertPreferences;
};

export type ManagementSourceData = {
  animals: Pick<Animal, 'id' | 'earTag' | 'name' | 'sex' | 'status'>[];
  lots: ManagementLot[];
  pastures: ManagementPasture[];
  memberships: ManagementMembership[];
  rotations: ManagementRotation[];
  feedPlans: ManagementFeedPlan[];
  lotFeedAssignments: ManagementLotFeedAssignment[];
  animalFeedAssignments: ManagementAnimalFeedAssignment[];
  feedOverrides: ManagementFeedOverride[];
  feedRecords: ManagementFeedRecord[];
  feedMovements: ManagementFeedMovement[];
  exposures: ManagementSireExposure[];
  preferences: ManagementAlertPreferences;
};
