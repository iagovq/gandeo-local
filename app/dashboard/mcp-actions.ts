'use server';

import { revalidatePath } from 'next/cache';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { assertCurrentUserFeature } from '@/lib/billing/entitlements';
import { randomBytes, createHash } from 'crypto';
import { recordAuditEventAdmin } from '@/lib/domain/audit/audit.service';
import { canRoleCreateMcpAccess } from '@/lib/domain/farms/farm-permissions';
import type { FarmRole } from '@/lib/domain/farms/farm.types';

export type McpApiKeyAccessLevel = 'read' | 'write' | 'admin';

const DEFAULT_MCP_KEY_TTL_DAYS = 180;
const MAX_MCP_KEY_TTL_DAYS = 365;

export async function createMcpApiKey(
  farmId: string,
  name: string,
  accessLevel: McpApiKeyAccessLevel = 'read',
  ttlDays: number = DEFAULT_MCP_KEY_TTL_DAYS,
) {
  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) {
    throw new Error('Unauthorized');
  }
  
  await assertCurrentUserFeature('mcp_api');

  if (!['read', 'write', 'admin'].includes(accessLevel)) {
    throw new Error('Invalid access level');
  }

  const { data: membership, error: membershipError } = await supabase
    .from('farm_members')
    .select('role')
    .eq('farm_id', farmId)
    .eq('user_id', authData.user.id)
    .maybeSingle();
  if (membershipError || !membership) {
    throw new Error('farm_membership_required');
  }
  if (!canRoleCreateMcpAccess(membership.role as FarmRole, accessLevel)) {
    throw new Error('mcp_access_level_forbidden');
  }

  const { data: farm, error: farmError } = await supabase.from('farms').select('id').eq('id', farmId).is('deleted_at', null).maybeSingle();
  if (farmError || !farm) throw new Error('farm_not_active');
  const normalizedName = name.trim();
  if (!normalizedName || normalizedName.length > 160) throw new Error('invalid_key_name');

  const boundedDays = Number.isFinite(ttlDays)
    ? Math.max(1, Math.min(MAX_MCP_KEY_TTL_DAYS, Math.trunc(ttlDays)))
    : DEFAULT_MCP_KEY_TTL_DAYS;
  const expiresAt = new Date(Date.now() + boundedDays * 24 * 60 * 60 * 1000).toISOString();

  // Generar token seguro
  const token = `gandeo_mcp_${randomBytes(32).toString('hex')}`;
  const tokenHash = createHash('sha256').update(token).digest('hex');
  const keyPrefix = token.slice(0, 19);

  let insertResult = await createAdminClient().from('api_keys').insert({
    name: normalizedName,
    token_hash: tokenHash,
    key_prefix: keyPrefix,
    expires_at: expiresAt,
    user_id: authData.user.id,
    farm_id: farmId,
    access_level: accessLevel,
  }).select('id').single();

  if (insertResult.error && (insertResult.error.code === '42703' || insertResult.error.code === 'PGRST204')) {
    insertResult = await createAdminClient().from('api_keys').insert({
      name: normalizedName,
      token_hash: tokenHash,
      user_id: authData.user.id,
      farm_id: farmId,
      access_level: accessLevel,
    }).select('id').single();
  }

  const { data: created, error } = insertResult;

  if (error) {
    console.error('Error creating MCP API Key:', error);
    throw new Error('Failed to create API Key');
  }

  await recordAuditEventAdmin({
    farmId,
    actorUserId: authData.user.id,
    actorType: 'user',
    action: 'mcp.api_key.created',
    entityType: 'api_key',
    entityId: created?.id ?? null,
    metadata: {
      accessLevel,
      keyPrefix,
      expiresAt,
    },
  });

  revalidatePath('/dashboard/settings/developer');
  
  // Devolvemos el token crudo solo esta vez
  return token;
}

export async function revokeMcpApiKey(keyId: string) {
  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) {
    throw new Error('Unauthorized');
  }

  const admin = createAdminClient();
  const { data: targetKey, error: lookupError } = await admin
    .from('api_keys')
    .select('*')
    .eq('id', keyId)
    .maybeSingle();

  if (lookupError || !targetKey) {
    throw new Error('Failed to revoke API Key');
  }

  let canRevoke = targetKey.user_id === authData.user.id;
  if (!canRevoke && targetKey.farm_id) {
    const { data: membership } = await supabase
      .from('farm_members')
      .select('role')
      .eq('farm_id', targetKey.farm_id)
      .eq('user_id', authData.user.id)
      .maybeSingle();
    canRevoke = membership?.role === 'owner';
  }

  if (!canRevoke) {
    throw new Error('Unauthorized');
  }

  const { error } = await admin
    .from('api_keys')
    .delete()
    .eq('id', keyId);

  if (error) {
    console.error('Error revoking MCP API Key:', error);
    throw new Error('Failed to revoke API Key');
  }

  if (targetKey.farm_id) {
    await recordAuditEventAdmin({
      farmId: targetKey.farm_id,
      actorUserId: authData.user.id,
      actorType: 'user',
      action: 'mcp.api_key.revoked',
      entityType: 'api_key',
      entityId: targetKey.id,
      metadata: {
        revokedOwnerUserId: targetKey.user_id,
        keyPrefix: targetKey.key_prefix ?? null,
        accessLevel: targetKey.access_level,
      },
    });
  }

  revalidatePath('/dashboard/settings/developer');
}
