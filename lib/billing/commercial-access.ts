import 'server-only';

import { cache } from 'react';
import type { SubscriptionPlanKey } from '@/lib/billing/entitlements';
import { getCurrentUser } from '@/lib/auth/current-user';

export type CommercialAccessReason =
  | 'own_subscription'
  | 'internal'
  | 'invitation'
  | 'covered_membership'
  | 'synchronizing'
  | 'none';

export type CommercialAccessPlanKey = SubscriptionPlanKey | 'internal_unrestricted';

export type CommercialAccess = {
  allowed: boolean;
  reason: CommercialAccessReason;
  planKey: CommercialAccessPlanKey | null;
  subscriptionStatus: string | null;
  currentPeriodEnd: string | null;
};


export function hasCommercialAccess(access: CommercialAccess) { return access.allowed; }
export function isInternalAccessEmail(email?: string | null) {
  return process.env.GANDEO_LOCAL === '1' && email === 'local@gandeo.invalid' &&
    /^http:\/\/127\.0\.0\.1:(3168|3268)$/.test(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '');
}
export async function resolveCommercialAccessByEmail(email: string, userId?: string | null): Promise<CommercialAccess> {
  const allowed = Boolean(userId) && isInternalAccessEmail(email);
  return { allowed, reason: allowed ? 'internal' : 'none', planKey: allowed ? 'internal_unrestricted' : null,
    subscriptionStatus: null, currentPeriodEnd: null };
}

export const resolveCurrentUserCommercialAccess = cache(async () => {
  const user = await getCurrentUser();
  return resolveCommercialAccessByEmail(user.email ?? '',user.id);
});
