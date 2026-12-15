import type { Document } from '@/lib/domain/documents/document.types';
import type { TreatmentWithMedication } from '@/lib/domain/health/health.types';
import type {
  BreedingEventWithDetails,
  BirthOffspring,
  BirthWithDetails,
  HeatDetection,
} from '@/lib/domain/reproduction/reproduction.types';
import type { Transaction } from '@/lib/domain/transactions/transaction.types';
import type { WeightRecord } from '@/lib/domain/weight/weight.types';
import type { AnimalFeedOverview } from '@/lib/domain/feed/feed.types';
import type { GestationEvent } from '@/lib/domain/reproduction/gestation-event.types';

export const animalSexes = ['female', 'male', 'unknown'] as const;
export const animalStatuses = ['active', 'sold', 'dead', 'missing', 'archived', 'exported'] as const;
export const animalEventTypes = ['created', 'updated', 'status_changed', 'note', 'retired'] as const;
export const animalIxpStatuses = ['none', 'pending', 'inscribed', 'rejected'] as const;

export type AnimalSex = (typeof animalSexes)[number];
export type AnimalStatus = (typeof animalStatuses)[number];
export type AnimalEventType = (typeof animalEventTypes)[number];
export type AnimalIxpStatus = (typeof animalIxpStatuses)[number];

export interface Animal {
  id: string;
  farmId: string;
  lotId: string | null;
  earTag: string | null;
  name: string | null;
  sex: AnimalSex;
  breed: string | null;
  birthDate: string | null;
  entryDate: string | null;
  exitDate: string | null;
  status: AnimalStatus;
  origin: string | null;
  motherEarTag: string | null;
  fatherEarTag: string | null;
  notes: string | null;
  ixpStatus: AnimalIxpStatus;
  ixpDate: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface DeletedAnimal extends Animal {
  deletedAt: string;
  deletedBy: string | null;
  purgeAfter: string;
}

export interface AnimalEvent {
  id: string;
  animalId: string;
  farmId: string;
  type: AnimalEventType;
  eventDate: string;
  notes: string | null;
  createdBy: string;
  createdAt: string;
}

export interface AnimalPhoto {
  id: string;
  farmId: string;
  animalId: string;
  storagePath: string;
  originalFilename: string;
  mimeType: string | null;
  sizeBytes: number | null;
  isPrimary: boolean;
  createdBy: string;
  createdAt: string;
  signedUrl?: string | null;
}

export interface AnimalNoteVersion {
  id: string;
  farmId: string;
  animalId: string;
  note: string | null;
  source: 'manual' | 'import' | 'system' | 'gandino';
  createdBy: string;
  createdAt: string;
}

export interface AnimalSummary {
  total: number;
  active: number;
  female: number;
  male: number;
  sold: number;
  dead: number;
}

export interface CreateAnimalInput {
  farmId: string;
  auditSource?: 'manual' | 'gandino';
  lotId?: string | null;
  earTag: string;
  name?: string | null;
  sex?: string | null;
  breed?: string | null;
  birthDate?: string | null;
  entryDate?: string | null;
  status?: string | null;
  origin?: string | null;
  motherEarTag?: string | null;
  notes?: string | null;
  ixpStatus?: string | null;
  ixpDate?: string | null;
}

export interface UpdateAnimalInput {
  animalId: string;
  lotId?: string | null;
  earTag: string;
  name?: string | null;
  sex?: string | null;
  breed?: string | null;
  birthDate?: string | null;
  entryDate?: string | null;
  exitDate?: string | null;
  status?: string | null;
  origin?: string | null;
  motherEarTag?: string | null;
  notes?: string | null;
  ixpStatus?: string | null;
  ixpDate?: string | null;
}

export type UpdateAnimalProfileFields = Partial<{
  earTag: string;
  name: string | null;
  sex: AnimalSex;
  breed: string | null;
  birthDate: string | null;
  entryDate: string | null;
  exitDate: string | null;
  origin: string | null;
  ixpStatus: AnimalIxpStatus;
  ixpDate: string | null;
}>;

export type RetireAnimalReason = 'sold' | 'dead' | 'slaughtered' | 'exported' | 'other';

export interface RetireAnimalInput {
  farmId: string;
  animalId: string;
  reason: RetireAnimalReason;
  date: string;
  destination?: string | null;
  price?: number | null;
  notes?: string | null;
}

export interface AnimalDetail {
  animal: Animal;
  events: AnimalEvent[];
  photos: AnimalPhoto[];
  treatments: TreatmentWithMedication[];
  heatDetections: HeatDetection[];
  breedingEvents: BreedingEventWithDetails[];
  births: BirthWithDetails[];
  birthInfo: { birth: BirthWithDetails; offspring: BirthOffspring } | null;
  weightRecords: WeightRecord[];
  documents: Document[];
  transactions: Transaction[];
  noteHistory: AnimalNoteVersion[];
  feedOverview: AnimalFeedOverview;
  gestationEvents: GestationEvent[];
}
