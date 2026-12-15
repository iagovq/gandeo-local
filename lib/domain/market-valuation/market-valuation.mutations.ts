import { z } from 'zod';

import { recordAuditEvent } from '@/lib/domain/audit/audit.service';
import { createClient } from '@/lib/supabase/server';

export const marketSettingsSchema = z.object({
  farmId: z.string().uuid(),
  defaultYieldPercent: z.coerce.number().min(40).max(70),
  rubiaGallegaYieldPercent: z.coerce.number().min(40).max(70),
  defaultClassification: z.enum(['R', 'U']),
});

export const animalMarketProfileSchema = z.object({
  farmId: z.string().uuid(),
  animalId: z.string().uuid(),
  stage: z.enum(['rearing_lactating', 'rearing_weaned', 'carcass', 'unclassified']),
  classification: z.enum(['R', 'U']).nullable(),
  yieldPercent: z.coerce.number().min(40).max(70).nullable(),
}).superRefine((value, context) => {
  if (value.stage === 'carcass' && value.classification == null) {
    context.addIssue({ code: 'custom', path: ['classification'], message: 'classification_required' });
  }
  if (value.stage !== 'carcass' && (value.classification != null || value.yieldPercent != null)) {
    context.addIssue({ code: 'custom', path: ['stage'], message: 'carcass_fields_not_allowed' });
  }
});

export const feedMarketMappingSchema = z.object({
  farmId: z.string().uuid(),
  feedProductId: z.string().uuid(),
  marketProductKey: z.string().regex(/^[a-z0-9-]+$/).nullable(),
});

async function authenticatedContext() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error('authentication_required');
  return { supabase, userId: data.user.id };
}

export async function saveFarmMarketSettings(input: z.input<typeof marketSettingsSchema>) {
  const value = marketSettingsSchema.parse(input);
  const { supabase, userId } = await authenticatedContext();
  const { error } = await supabase.from('farm_market_settings').upsert({
    farm_id: value.farmId,
    default_carcass_yield_percent: value.defaultYieldPercent,
    rubia_gallega_yield_percent: value.rubiaGallegaYieldPercent,
    default_carcass_classification: value.defaultClassification,
    updated_by: userId,
  }, { onConflict: 'farm_id' });
  if (error) throw new Error(error.message);
  await recordAuditEvent({ farmId: value.farmId, actorUserId: userId, action: 'market_settings_updated', entityType: 'farm_market_settings', entityId: value.farmId, metadata: { defaultYieldPercent: value.defaultYieldPercent, rubiaGallegaYieldPercent: value.rubiaGallegaYieldPercent, defaultClassification: value.defaultClassification } });
}

export async function confirmAnimalMarketProfile(input: z.input<typeof animalMarketProfileSchema>) {
  const value = animalMarketProfileSchema.parse(input);
  const { supabase, userId } = await authenticatedContext();
  const { error } = await supabase.from('animal_market_profiles').upsert({
    farm_id: value.farmId,
    animal_id: value.animalId,
    commercial_stage: value.stage,
    carcass_classification: value.stage === 'carcass' ? value.classification : null,
    carcass_yield_percent: value.stage === 'carcass' ? value.yieldPercent : null,
    confirmed_by_user: true,
    confirmed_by: userId,
    confirmed_at: new Date().toISOString(),
  }, { onConflict: 'farm_id,animal_id' });
  if (error) throw new Error(error.message);
  await recordAuditEvent({ farmId: value.farmId, actorUserId: userId, action: 'market_profile_confirmed', entityType: 'animal_market_profile', entityId: value.animalId, metadata: { stage: value.stage, classification: value.classification, yieldPercent: value.yieldPercent } });
}

export async function saveFeedMarketMapping(input: z.input<typeof feedMarketMappingSchema>) {
  const value = feedMarketMappingSchema.parse(input);
  const { supabase, userId } = await authenticatedContext();
  const query = value.marketProductKey
    ? supabase.from('feed_market_mappings').upsert({ farm_id: value.farmId, feed_product_id: value.feedProductId, market_product_key: value.marketProductKey, confirmed_by: userId, confirmed_at: new Date().toISOString() }, { onConflict: 'farm_id,feed_product_id' })
    : supabase.from('feed_market_mappings').delete().eq('farm_id', value.farmId).eq('feed_product_id', value.feedProductId);
  const { error } = await query;
  if (error) throw new Error(error.message);
  await recordAuditEvent({ farmId: value.farmId, actorUserId: userId, action: 'feed_market_mapping_confirmed', entityType: 'feed_market_mapping', entityId: value.feedProductId, metadata: { marketProductKey: value.marketProductKey } });
}
