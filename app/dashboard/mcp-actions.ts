'use server';

import { revalidatePath } from 'next/cache';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { assertCurrentUserFeature } from '@/lib/billing/entitlements';
import { randomBytes, createHash } from 'crypto';
import { canRoleCreateMcpAccess } from '@/lib/domain/farms/farm-permissions';
import type { FarmRole } from '@/lib/domain/farms/farm.types';

export type McpApiKeyAccessLevel = 'read' | 'write' | 'admin';

export async function createMcpApiKey(
  farmId: string,
  name: string,
  accessLevel: McpApiKeyAccessLevel = 'read',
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

  // Generar token seguro
  const token = `gandeo_mcp_${randomBytes(32).toString('hex')}`;
  const tokenHash = createHash('sha256').update(token).digest('hex');

  const { error } = await createAdminClient().from('api_keys').insert({
    name: normalizedName,
    token_hash: tokenHash,
    user_id: authData.user.id,
    farm_id: farmId,
    access_level: accessLevel,
  });

  if (error) {
    console.error('Error creating MCP API Key:', error);
    throw new Error('Failed to create API Key');
  }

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

  const { error } = await supabase
    .from('api_keys')
    .delete()
    .eq('id', keyId)
    .eq('user_id', authData.user.id);

  if (error) {
    console.error('Error revoking MCP API Key:', error);
    throw new Error('Failed to revoke API Key');
  }

  revalidatePath('/dashboard/settings/developer');
}
