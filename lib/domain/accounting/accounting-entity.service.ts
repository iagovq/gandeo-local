import { z } from 'zod';

import { createClient } from '@/lib/supabase/server';

const createEntitySchema = z.object({
  legalName: z.string().trim().min(2).max(200),
  taxIdentifier: z.string().trim().min(3).max(30).nullable().optional(),
  farmId: z.string().uuid(),
  fiscalYear: z.number().int().min(2000).max(2200),
});

export async function createAccountingEntity(
  input: z.input<typeof createEntitySchema>,
) {
  const parsed = createEntitySchema.parse(input);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('create_accounting_entity', {
    legal_name: parsed.legalName,
    tax_identifier: parsed.taxIdentifier ?? '',
    farm_id: parsed.farmId,
    fiscal_year: parsed.fiscalYear,
  });
  if (error || !data) throw new Error(error?.message ?? 'accounting_create_failed');
  return String(data);
}

export async function getAccountingEntitiesForCurrentUser() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('accounting_entities')
    .select(
      'id, legal_name, tax_identifier, currency, accounting_members!inner(role), accounting_entity_farms(farm_id)',
    )
    .order('legal_name');
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function addFarmToAccountingEntity(
  accountingEntityId: string,
  farmId: string,
) {
  const parsed = z
    .object({
      accountingEntityId: z.string().uuid(),
      farmId: z.string().uuid(),
    })
    .parse({ accountingEntityId, farmId });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('accounting_unauthorized');
  const { data, error } = await supabase
    .from('accounting_entity_farms')
    .insert({
      accounting_entity_id: parsed.accountingEntityId,
      farm_id: parsed.farmId,
      created_by: user.id,
    })
    .select('*')
    .single();
  if (error || !data) throw new Error(error?.message ?? 'accounting_farm_add_failed');
  return data;
}

export async function createFiscalYear(
  accountingEntityId: string,
  fiscalYear: number,
) {
  const parsed = z
    .object({
      accountingEntityId: z.string().uuid(),
      fiscalYear: z.number().int().min(2000).max(2200),
    })
    .parse({ accountingEntityId, fiscalYear });
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('create_accounting_fiscal_year', {
    accounting_entity_id: parsed.accountingEntityId,
    fiscal_year: parsed.fiscalYear,
  });
  if (error || !data) throw new Error(error?.message ?? 'accounting_year_failed');
  return String(data);
}
