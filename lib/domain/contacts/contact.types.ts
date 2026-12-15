export const contactTypes = ['supplier', 'customer', 'both', 'other'] as const;

export type ContactType = (typeof contactTypes)[number];

export interface Contact {
  id: string;
  farmId: string;
  type: ContactType;
  name: string;
  taxId: string | null;
  email: string | null;
  phone: string | null;
  notes: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface FindOrCreateContactInput {
  farmId: string;
  type: string;
  name?: string | null;
}
