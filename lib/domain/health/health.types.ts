// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Health Domain Types — Sanidad, tratamientos, medicamentos
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export type TreatmentType = 'vaccination' | 'treatment' | 'deworming' | 'surgery' | 'other';
export type TreatmentStatus = 'scheduled' | 'completed' | 'cancelled';

export type Medication = {
  id: string;
  farmId: string;
  name: string;
  activeIngredient: string | null;
  manufacturer: string | null;
  withdrawalDaysMeat: number | null;
  withdrawalDaysMilk: number | null;
  unit: string;
  notes: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

export type MedicationTemplate = {
  id: string;
  name: string;
  activeIngredient: string | null;
  manufacturer: string | null;
  unit: string;
  category: 'antiparasitic' | 'anti_inflammatory' | 'antibiotic' | 'vaccine' | 'other';
  species: 'bovine';
  cimaRegistration: string | null;
  sourceUrl: string | null;
  notes: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

export type Treatment = {
  id: string;
  farmId: string;
  animalId: string;
  medicationId: string | null;
  type: TreatmentType;
  description: string;
  dosage: string | null;
  administeredBy: string | null;
  treatmentDate: string;
  withdrawalEndDate: string | null;
  status: TreatmentStatus;
  notes: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

export type TreatmentWithMedication = Treatment & {
  medication?: Medication | null;
};

export type CreateMedicationInput = {
  name: string;
  activeIngredient?: string;
  manufacturer?: string;
  withdrawalDaysMeat?: number;
  withdrawalDaysMilk?: number;
  unit?: string;
  notes?: string;
};

export type UpdateMedicationInput = Partial<CreateMedicationInput>;

export type CreateTreatmentInput = {
  animalId: string;
  auditSource?: 'manual' | 'gandino';
  medicationId?: string;
  type: TreatmentType;
  description: string;
  dosage?: string;
  administeredBy?: string;
  treatmentDate: string;
  status?: TreatmentStatus;
  notes?: string;
};

export type UpdateTreatmentInput = Partial<CreateTreatmentInput>;

export type HealthSummary = {
  totalTreatments: number;
  pendingTreatments: number;
  upcomingWithdrawals: number;
  totalMedications: number;
};
