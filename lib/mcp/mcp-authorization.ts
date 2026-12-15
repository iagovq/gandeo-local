import 'server-only';

import { createAdminClient } from '@/lib/supabase/admin';
import { resolveCommercialAccessByEmail } from '@/lib/billing/commercial-access';
import { getEntitlementsForPlan } from '@/lib/billing/entitlements';
import { getEffectiveMcpAccessLevel, type McpAccessLevel } from '@/lib/mcp/mcp-access';
import type { FarmRole } from '@/lib/domain/farms/farm.types';

export type McpAuthorization = {
  keyId: string;
  userId: string;
  farmId: string;
  accessLevel: McpAccessLevel;
};

/** Authorize each invocation from live database state, including existing SSE sessions. */
export async function assertMcpAuthorization(expected: McpAuthorization) {
  const admin = createAdminClient();
  const { data: key, error: keyError } = await admin.from('api_keys')
    .select('*').eq('id', expected.keyId).maybeSingle();
  if (keyError || !key || key.user_id !== expected.userId || key.farm_id !== expected.farmId) {
    throw new Error('mcp_key_revoked');
  }
  const expiresAt = typeof (key as { expires_at?: unknown }).expires_at === 'string'
    ? (key as { expires_at: string }).expires_at
    : null;
  if (expiresAt && new Date(expiresAt).getTime() <= Date.now()) {
    throw new Error('mcp_key_expired');
  }
  const { data: farm, error: farmError } = await admin.from('farms')
    .select('id').eq('id', expected.farmId).is('deleted_at', null).maybeSingle();
  if (farmError || !farm) throw new Error('farm_not_active');
  const { data: membership, error: membershipError } = await admin.from('farm_members')
    .select('role').eq('farm_id', expected.farmId).eq('user_id', expected.userId).maybeSingle();
  if (membershipError || !membership) throw new Error('farm_membership_required');
  const effective = getEffectiveMcpAccessLevel(membership.role as FarmRole, key.access_level as McpAccessLevel);
  if (!effective || effective !== expected.accessLevel) throw new Error('mcp_authorization_changed');
  const { data: profile, error: profileError } = await admin.from('profiles')
    .select('email').eq('id', expected.userId).maybeSingle();
  if (profileError || !profile?.email) throw new Error('billing_user_required');
  const commercial = await resolveCommercialAccessByEmail(profile.email, expected.userId);
  if (!commercial.allowed || !getEntitlementsForPlan(commercial.planKey ?? 'no_active_subscription').features.mcp_api) {
    throw new Error('billing_feature_unavailable');
  }
}
