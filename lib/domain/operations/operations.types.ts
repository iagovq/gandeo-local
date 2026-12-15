import type {
  CuadernoActivityPriority,
  CuadernoActivityType,
  CuadernoIncidentCategory,
} from '@/lib/domain/cuaderno/cuaderno-activity';

export type OperationalUnitMode = 'simple' | 'operational' | 'precise';
export type SectorKind = 'permanent' | 'temporary';
export type SectorSource = 'manual' | 'suggested' | 'imported';
export type GrazingOccupationStatus = 'planned' | 'active' | 'completed' | 'cancelled';
export type GrazingOccupationKind = 'grazing' | 'rest' | 'closure' | 'other';

export type OperationalUnit = {
  id: string;
  farmId: string;
  name: string;
  description: string | null;
  areaHectares: string | null;
  centroidLat: string | null;
  centroidLng: string | null;
  managementMode: OperationalUnitMode;
  contiguousConfirmed: boolean;
  createdAt: string;
  updatedAt: string;
};

export type PastureSector = {
  id: string;
  farmId: string;
  operationalUnitId: string;
  name: string;
  areaHectares: string;
  sectorKind: SectorKind;
  source: SectorSource;
  active: boolean;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
};

export type OperationalUnitPastureLink = {
  id: string;
  farmId: string;
  operationalUnitId: string;
  pastureId: string;
  createdAt: string;
};

export type FieldActivity = {
  id: string;
  farmId: string;
  operationalUnitId: string;
  pastureId: string | null;
  activityType: CuadernoActivityType | 'fertilization' | 'seeding' | 'fencing' | 'irrigation' | 'other';
  sectorId: string | null;
  lotId: string | null;
  incidentCategory: CuadernoIncidentCategory | null;
  priority: CuadernoActivityPriority;
  dueDate: string | null;
  plannedDate: string | null;
  completedDate: string | null;
  status: 'planned' | 'in_progress' | 'completed' | 'cancelled';
  provider: string | null;
  notes: string | null;
  mowing: {
    sectorId: string | null;
    cutNumber: number | null;
    areaHectares: string | null;
    isPartial: boolean;
    cutDate: string | null;
    estimatedYieldKg: string | null;
    actualYieldKg: string | null;
    destination: string | null;
    weatherNotes: string | null;
    qualityNotes: string | null;
  } | null;
  createdAt: string;
  updatedAt: string;
};

export type GrazingOccupation = {
  id: string;
  farmId: string;
  operationalUnitId: string;
  pastureId: string | null;
  sectorId: string | null;
  sectorName: string | null;
  lotId: string | null;
  lotName: string | null;
  areaHectares: string | null;
  occupationKind: GrazingOccupationKind;
  startedAt: string;
  endedAt: string | null;
  status: GrazingOccupationStatus;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CreateOperationalUnitInput = {
  farmId: string;
  name: string;
  description?: string | null;
  areaHectares?: string | null;
  centroidLat?: string | null;
  centroidLng?: string | null;
  managementMode?: OperationalUnitMode;
  contiguousConfirmed: boolean;
  pastureIds?: string[];
};

export type CreatePastureSectorInput = {
  farmId: string;
  operationalUnitId: string;
  name: string;
  areaHectares: string;
  sectorKind?: SectorKind;
  source?: SectorSource;
  notes?: string | null;
};

export type CreateGrazingOccupationInput = {
  farmId: string;
  operationalUnitId: string;
  pastureId?: string | null;
  sectorId?: string | null;
  lotId?: string | null;
  startedAt: string;
  endedAt?: string | null;
  status?: GrazingOccupationStatus;
  notes?: string | null;
};

export type CreateMowingActivityInput = {
  farmId: string;
  operationalUnitId: string;
  pastureId?: string | null;
  plannedDate?: string | null;
  completedDate?: string | null;
  status?: 'planned' | 'in_progress' | 'completed' | 'cancelled';
  cutNumber?: string | null;
  sectorId?: string | null;
  areaHectares?: string | null;
  isPartial?: boolean;
  cutDate?: string | null;
  estimatedYieldKg?: string | null;
  actualYieldKg?: string | null;
  destination?: string | null;
  weatherNotes?: string | null;
  qualityNotes?: string | null;
  notes?: string | null;
};

export type CreateCuadernoActivityInput = {
  farmId: string;
  operationalUnitId: string;
  activityType: string;
  activityDate: string;
  pastureId?: string | null;
  sectorId?: string | null;
  lotId?: string | null;
  notes?: string | null;
  incidentCategory?: string | null;
  priority?: string | null;
  dueDate?: string | null;
  createTask?: boolean;
  areaHectares?: string | null;
  isPartial?: boolean;
  cutNumber?: string | null;
  estimatedYieldKg?: string | null;
  actualYieldKg?: string | null;
  destination?: string | null;
  weatherNotes?: string | null;
  qualityNotes?: string | null;
  evidenceDocumentIds?: string[];
  evidenceFiles?: File[];
};
