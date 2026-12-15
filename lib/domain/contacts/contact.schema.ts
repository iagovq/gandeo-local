import { contactTypes, type ContactType } from '@/lib/domain/contacts/contact.types';

function normalizeOptionalText(value: string | null | undefined) {
  const normalized = value?.trim();
  return normalized ? normalized : null;
}

export function isContactType(value: string): value is ContactType {
  return contactTypes.some((contactType) => contactType === value);
}

export function normalizeContactInput(input: {
  farmId: string;
  type: string;
  name?: string | null;
}) {
  const name = normalizeOptionalText(input.name);

  if (!name) {
    return null;
  }

  return {
    farmId: input.farmId.trim(),
    type: isContactType(input.type) ? input.type : 'other',
    name,
  };
}
