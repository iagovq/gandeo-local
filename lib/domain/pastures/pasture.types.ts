import type { PastureZonePolygon } from '@/lib/domain/pastures/pasture-zone.types';

export type PastureQuickStatus = 'available' | 'grazing' | 'resting';

export type Pasture = {
  id: string;
  farmId: string;
  name: string;
  areaHectares: string | null;
  coordinates: Record<string, unknown> | null;
  boundaryGeojson: PastureZonePolygon | null;
  cadastralReference: string | null;
  province: string | null;
  municipality: string | null;
  polygon: string | null;
  parcel: string | null;
  placeName: string | null;
  centroidLat: string | null;
  centroidLng: string | null;
  source: 'manual' | 'catastro' | 'sigpac';
  accessNotes: string | null;
  waterNotes: string | null;
  fencingStatus: 'unknown' | 'good' | 'needs_review' | 'poor' | null;
  pastureStatus: 'unknown' | PastureQuickStatus | 'needs_work' | null;
  lastReviewedAt: string | null;
  currentLotId: string | null;
  currentLotName: string | null;
  notes: string | null;
  currentGrazingDays: number | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

export type PastureRotation = {
  id: string;
  farmId: string;
  pastureId: string;
  lotId: string;
  lotName: string | null;
  startDate: string;
  endDate: string | null;
  notes: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

export type CreatePastureInput = {
  farmId: string;
  name: string;
  areaHectares?: string | null;
  cadastralReference?: string | null;
  province?: string | null;
  municipality?: string | null;
  polygon?: string | null;
  parcel?: string | null;
  placeName?: string | null;
  centroidLat?: string | null;
  centroidLng?: string | null;
  source?: 'manual' | 'catastro' | 'sigpac';
  accessNotes?: string | null;
  waterNotes?: string | null;
  fencingStatus?: 'unknown' | 'good' | 'needs_review' | 'poor' | null;
  pastureStatus?: 'unknown' | 'available' | 'grazing' | 'resting' | 'needs_work' | null;
  lastReviewedAt?: string | null;
  notes?: string | null;
  boundaryGeojson?: PastureZonePolygon | null;
};

export type AssignPastureLotInput = {
  farmId: string;
  pastureId: string;
  lotId: string;
  startDate: string;
  notes?: string | null;
};
