// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Reproduction Domain Types — Celos, inseminaciones, partos
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export type HeatIntensity = 'weak' | 'moderate' | 'strong';
export type HeatMethod = 'visual' | 'teaser' | 'sensor' | 'other';

export type BreedingMethod = 'ai' | 'natural' | 'embryo_transfer' | 'other';
export type BreedingStatus = 'pending' | 'confirmed' | 'failed' | 'unknown';

export type DeliveryDifficulty = 'unassisted' | 'easy' | 'difficult' | 'unknown';
export type DeliveryIntervention = 'none' | 'assisted' | 'cesarean' | 'unknown';
export type CalfOutcome = 'live' | 'stillborn';
export type CalfSucklingStatus = 'alone' | 'needs_help' | 'not_suckling' | 'unknown';

export type PregnancyResult = 'positive' | 'negative' | 'uncertain' | 'recheck';
export type PregnancyMethod = 'palpation' | 'ultrasound' | 'blood' | 'visual' | 'other';

export type DeliveryType = 'normal' | 'assisted' | 'cesarean' | 'stillborn';

export type HeatDetection = {
  id: string;
  farmId: string;
  animalId: string;
  detectionDate: string;
  intensity: HeatIntensity;
  method: HeatMethod | null;
  notes: string | null;
  expectedHeatEnd: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

export type BreedingEvent = {
  id: string;
  farmId: string;
  femaleId: string;
  method: BreedingMethod;
  eventDate: string;
  sireId: string | null;
  sireName: string | null;
  sireBreed: string | null;
  semenBatch: string | null;
  technician: string | null;
  expectedBirthDate: string | null;
  status: BreedingStatus;
  notes: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

export type BreedingEventWithDetails = BreedingEvent & {
  female?: { earTag: string; name: string | null } | null;
  sire?: { earTag: string; name: string | null } | null;
};

export type PregnancyCheck = {
  id: string;
  farmId: string;
  breedingEventId: string | null;
  animalId: string;
  checkDate: string;
  method: PregnancyMethod | null;
  result: PregnancyResult;
  expectedBirthDate: string | null;
  notes: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

export type PregnancyCheckWithDetails = PregnancyCheck & {
  animal?: { earTag: string; name: string | null; sex: string; status: string } | null;
};

export type BirthOffspring = {
  id: string;
  farmId: string;
  birthId: string;
  animalId: string;
  birthOrder: number | null;
  sex: string;
  weightKg: number | null;
  vitality: string | null;
  outcome: CalfOutcome;
  sucklingStatus: CalfSucklingStatus | null;
  notes: string | null;
  animal?: { earTag: string | null; name: string | null; status: string } | null;
  createdBy: string;
  createdAt: string;
};

export type Birth = {
  id: string;
  farmId: string;
  motherId: string;
  breedingEventId: string | null;
  birthDate: string;
  birthTime: string | null;
  birthPlace: string | null;
  deliveryType: DeliveryType;
  deliveryDifficulty: DeliveryDifficulty | null;
  deliveryIntervention: DeliveryIntervention | null;
  veterinarianAttended: boolean | null;
  sireId: string | null;
  sireName: string | null;
  sireEarTag: string | null;
  sireStatus: 'identified' | 'unknown';
  complications: string | null;
  assistedBy: string | null;
  notes: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

export type BirthWithDetails = Birth & {
  mother?: { earTag: string | null; name: string | null; birthDate: string | null } | null;
  sire?: { earTag: string | null; name: string | null } | null;
  offspring?: BirthOffspring[];
  metrics?: BirthMetrics;
};

export type BirthMetrics = {
  motherParity: number | null;
  intercalvingDays: number | null;
  motherAgeMonths: number | null;
  sireBirthCount: number | null;
};

export type CreateHeatInput = {
  animalId: string;
  detectionDate: string;
  intensity: HeatIntensity;
  method?: HeatMethod;
  notes?: string;
};

export type UpdateHeatInput = Partial<CreateHeatInput>;

export type CreateBreedingInput = {
  femaleId: string;
  method: BreedingMethod;
  status?: BreedingStatus;
  eventDate: string;
  sireId?: string;
  sireName?: string;
  sireBreed?: string;
  semenBatch?: string;
  technician?: string;
  expectedBirthDate?: string;
  notes?: string;
};

export type UpdateBreedingInput = Partial<CreateBreedingInput> & {
  status?: BreedingStatus;
};

export type CreatePregnancyCheckInput = {
  breedingEventId?: string;
  animalId: string;
  checkDate: string;
  method?: PregnancyMethod;
  result: PregnancyResult;
  expectedBirthDate?: string;
  notes?: string;
};

export type CreateBirthInput = {
  motherId: string;
  breedingEventId?: string;
  birthDate: string;
  birthTime?: string;
  birthPlace?: string;
  deliveryType?: DeliveryType;
  deliveryDifficulty: DeliveryDifficulty;
  deliveryIntervention: DeliveryIntervention;
  veterinarianAttended: boolean;
  complications?: string;
  assistedBy?: string;
  notes?: string;
  sireId?: string;
  sireName?: string;
  sireUnknown: boolean;
  offspring?: {
    animalId?: string;
    birthOrder?: number;
    earTag?: string;
    name?: string;
    sex: string;
    outcome: CalfOutcome;
    weightKg?: number;
    sucklingStatus?: CalfSucklingStatus;
    notes?: string;
  }[];
};

export type UpdateBirthInput = Partial<CreateBirthInput>;

export type ReproductionSummary = {
  totalBreedingEvents: number;
  confirmedPregnancies: number;
  pendingBirths: number;
  totalBirthsThisYear: number;
  upcomingExpectedBirths: number;
};
