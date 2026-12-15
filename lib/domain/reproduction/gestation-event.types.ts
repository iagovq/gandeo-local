export const gestationEventTypes = [
  'heat',
  'insemination',
  'bull_service',
  'pregnancy_check',
  'abortion',
  'loss',
  'birth',
  'weaning',
  'other',
] as const;

export type GestationEventType = (typeof gestationEventTypes)[number];
export type GestationOutcome = 'positive' | 'negative' | 'uncertain' | 'normal' | 'complication' | 'loss' | 'unknown';
export const gestationOutcomes = ['positive', 'negative', 'uncertain', 'normal', 'complication', 'loss', 'unknown'] as const;

export type GestationEvent = {
  id: string;
  farmId: string;
  animalId: string;
  animalLabel: string | null;
  breedingEventId: string | null;
  eventType: GestationEventType;
  eventDate: string;
  outcome: GestationOutcome | null;
  details: Record<string, unknown>;
  notes: string | null;
  createdAt: string;
};

export type CreateGestationEventInput = {
  farmId: string;
  animalId: string;
  breedingEventId?: string | null;
  eventType: GestationEventType;
  eventDate: string;
  outcome?: GestationOutcome | null;
  details?: Record<string, unknown>;
  notes?: string | null;
};

export type UpdateGestationEventInput = CreateGestationEventInput & {
  eventId: string;
};
