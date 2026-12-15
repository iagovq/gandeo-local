import { normalizeContactInput } from '@/lib/domain/contacts/contact.schema';
import { contactTypes } from '@/lib/domain/contacts/contact.types';
import { recordAuditEvent } from '@/lib/domain/audit/audit.service';
import { assertCurrentUserCanEditFarmData } from '@/lib/domain/farms/farm.service';
import type {
  Contact,
  ContactType,
  FindOrCreateContactInput,
} from '@/lib/domain/contacts/contact.types';
import { createClient } from '@/lib/supabase/server';

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

type ContactRow = {
  id: string;
  farm_id: string;
  type: ContactType;
  name: string;
  tax_id: string | null;
  email: string | null;
  phone: string | null;
  notes: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
};

function mapContact(row: ContactRow): Contact {
  return {
    id: row.id,
    farmId: row.farm_id,
    type: row.type,
    name: row.name,
    taxId: row.tax_id,
    email: row.email,
    phone: row.phone,
    notes: row.notes,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function getAuthenticatedUser(supabase: SupabaseClient) {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error) {
    throw new Error(error.message);
  }

  if (!user) {
    throw new Error('Authentication required');
  }

  return user;
}

export async function getContactsForFarm(farmId: string, customClient?: SupabaseClient) {
  const supabase = customClient ?? await createClient();
  const { data, error } = await supabase
    .from('contacts')
    .select('id,farm_id,type,name,tax_id,email,phone,notes,created_by,created_at,updated_at')
    .eq('farm_id', farmId)
    .order('name', { ascending: true });

  if (error) {
    throw new Error(error.message);
  }

  return ((data ?? []) as ContactRow[]).map(mapContact);
}

export async function findOrCreateContactForFarm(input: FindOrCreateContactInput) {
  const normalized = normalizeContactInput(input);

  if (!normalized) {
    return null;
  }

  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);

  const { data: existing, error: existingError } = await supabase
    .from('contacts')
    .select('id,farm_id,type,name,tax_id,email,phone,notes,created_by,created_at,updated_at')
    .eq('farm_id', normalized.farmId)
    .ilike('name', normalized.name)
    .limit(1)
    .maybeSingle();

  if (existingError) {
    throw new Error(existingError.message);
  }

  if (existing) {
    return mapContact(existing as ContactRow);
  }

  const { data, error } = await supabase
    .from('contacts')
    .insert({
      farm_id: normalized.farmId,
      type: normalized.type,
      name: normalized.name,
      created_by: user.id,
    })
    .select('id,farm_id,type,name,tax_id,email,phone,notes,created_by,created_at,updated_at')
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return mapContact(data as ContactRow);
}

function normalizeContactField(value: string | null | undefined, maxLength: number, code: string) {
  if (value === null) return null;
  const normalized = value?.trim() ?? '';
  if (normalized.length > maxLength) throw new Error(code);
  return normalized || null;
}

export async function createContactForFarm(input: {
  farmId: string;
  type: string;
  name: string;
  taxId?: string;
  email?: string;
  phone?: string;
  notes?: string;
}) {
  await assertCurrentUserCanEditFarmData(input.farmId);
  if (!contactTypes.includes(input.type as ContactType)) throw new Error('contact_type_invalid');
  const name = input.name.trim();
  if (!name || name.length > 160) throw new Error('contact_name_required');
  const email = normalizeContactField(input.email, 254, 'contact_email_invalid');
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('contact_email_invalid');
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);
  const { data, error } = await supabase.from('contacts').insert({
    farm_id: input.farmId,
    type: input.type,
    name,
    tax_id: normalizeContactField(input.taxId, 32, 'contact_tax_id_invalid'),
    email,
    phone: normalizeContactField(input.phone, 40, 'contact_phone_invalid'),
    notes: normalizeContactField(input.notes, 2_000, 'contact_notes_invalid'),
    created_by: user.id,
  }).select('id,farm_id,type,name,tax_id,email,phone,notes,created_by,created_at,updated_at').single();
  if (error) throw new Error(error.code === '23505' ? 'contact_duplicate' : error.message);
  const contact = mapContact(data as ContactRow);
  await recordAuditEvent({ farmId: input.farmId, actorUserId: user.id, action: 'contact.created_by_gandino', entityType: 'contact', entityId: contact.id, metadata: { type: contact.type } });
  return contact;
}

export async function updateContactForFarm(input: {
  farmId: string;
  contactId: string;
  fields: Partial<Pick<Contact, 'type' | 'name' | 'taxId' | 'email' | 'phone' | 'notes'>>;
}) {
  await assertCurrentUserCanEditFarmData(input.farmId);
  if (Object.keys(input.fields).length === 0) throw new Error('contact_update_empty');
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);
  const updateData: Record<string, unknown> = {};
  if (input.fields.type !== undefined) {
    if (!contactTypes.includes(input.fields.type)) throw new Error('contact_type_invalid');
    updateData.type = input.fields.type;
  }
  if (input.fields.name !== undefined) {
    const name = input.fields.name.trim();
    if (!name || name.length > 160) throw new Error('contact_name_required');
    updateData.name = name;
  }
  if (input.fields.taxId !== undefined) updateData.tax_id = normalizeContactField(input.fields.taxId, 32, 'contact_tax_id_invalid');
  if (input.fields.email !== undefined) {
    const email = normalizeContactField(input.fields.email, 254, 'contact_email_invalid');
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('contact_email_invalid');
    updateData.email = email;
  }
  if (input.fields.phone !== undefined) updateData.phone = normalizeContactField(input.fields.phone, 40, 'contact_phone_invalid');
  if (input.fields.notes !== undefined) updateData.notes = normalizeContactField(input.fields.notes, 2_000, 'contact_notes_invalid');
  const { data, error } = await supabase.from('contacts').update(updateData)
    .eq('farm_id', input.farmId).eq('id', input.contactId)
    .select('id,farm_id,type,name,tax_id,email,phone,notes,created_by,created_at,updated_at').maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error('contact_not_found');
  const contact = mapContact(data as ContactRow);
  await recordAuditEvent({ farmId: input.farmId, actorUserId: user.id, action: 'contact.updated_by_gandino', entityType: 'contact', entityId: contact.id, metadata: { updatedFields: Object.keys(updateData) } });
  return contact;
}
