import { cache } from 'react';
import { resolveCurrentUserCommercialAccess } from '@/lib/billing/commercial-access';
import {
  type BillingFeature,
  type SubscriptionPlanKey,
} from '@/lib/billing/plan-catalog';

export type { BillingFeature, SubscriptionPlanKey } from '@/lib/billing/plan-catalog';
export type EntitlementPlanKey = SubscriptionPlanKey | 'internal_unrestricted' | 'no_active_subscription';

export type PlanEntitlements = {
  planKey: EntitlementPlanKey;
  maxAnimals: number | null;
  maxFarms: number | null;
  monthlyDocumentAnalyses: number | null;
  features: Record<BillingFeature, boolean>;
};

export function getEntitlementsForPlan(planKey: EntitlementPlanKey): PlanEntitlements {
  const local = planKey === 'internal_unrestricted';
  return {
    planKey,
    maxAnimals: null,
    maxFarms: null,
    monthlyDocumentAnalyses: null,
    features: {
      animal_profit: local,
      document_zip_export: local,
      farm_invites: false,
      lots: local,
      monthly_report: local,
      mcp_api: local,
      operational_reports: local,
      pastures: local,
      professional_finance: local,
    },
  };
}
export const getCurrentUserEntitlements = cache(async () => {
  const access = await resolveCurrentUserCommercialAccess();
  return getEntitlementsForPlan(access.planKey ?? 'no_active_subscription');
});

export async function getCurrentUserBillingSummary() {
  const access = await resolveCurrentUserCommercialAccess();
  const planKey = access.planKey ?? 'no_active_subscription';

  return {
    ...getEntitlementsForPlan(planKey),
    subscriptionStatus: access.subscriptionStatus,
    currentPeriodEnd: access.currentPeriodEnd,
    isInternalAccess: planKey === 'internal_unrestricted',
  };
}

export async function assertCurrentUserFeature(feature: BillingFeature) {
  const entitlements = await getCurrentUserEntitlements();

  if (!entitlements.features[feature]) {
    throw new Error('billing_feature_unavailable');
  }

  return entitlements;
}


export async function assertCurrentUserCanCreateFarm() {
  const access = await resolveCurrentUserCommercialAccess();
  if (!access.allowed) throw new Error('local_user_required');
  return getEntitlementsForPlan('internal_unrestricted');
}
export async function assertCurrentUserCanCreateAnimals(farmId: string, count = 1) {
  if (!farmId || !Number.isSafeInteger(count) || count < 1) throw new Error('animal_count_invalid');
  return assertCurrentUserCanCreateFarm();
}
