import 'server-only';

import {
  getCurrentUserEntitlements,
  getEntitlementsForPlan,
  type PlanEntitlements,
} from '@/lib/billing/entitlements';
import { resolveCommercialAccessByEmail } from '@/lib/billing/commercial-access';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

const quotaTimeZone = 'Europe/Madrid';

export type DocumentAnalysisQuota = {
  allowed: boolean;
  planKey: PlanEntitlements['planKey'];
  limit: number | null;
  currentCount: number;
  remaining: number | null;
  isUnlimited: boolean;
  periodStart: string;
  resetAt: string;
};

function getDatePart(parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes) {
  return parts.find((part) => part.type === type)?.value ?? '';
}

export function getDocumentAnalysisPeriodStart(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: quotaTimeZone,
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(date);

  return `${getDatePart(parts, 'year')}-${getDatePart(parts, 'month')}-01`;
}

function getNextMonthResetAt(periodStart: string) {
  const [year, month] = periodStart.split('-').map(Number);
  const nextMonth = new Date(Date.UTC(year, month, 1));
  return nextMonth.toISOString();
}

function buildQuotaStatus(
  planKey: PlanEntitlements['planKey'],
  limit: number | null,
  currentCount: number,
  periodStart = getDocumentAnalysisPeriodStart(),
  allowed = true,
): DocumentAnalysisQuota {
  const isUnlimited = limit === null;

  return {
    allowed,
    planKey,
    limit,
    currentCount,
    remaining: isUnlimited ? null : Math.max(0, limit - currentCount),
    isUnlimited,
    periodStart,
    resetAt: getNextMonthResetAt(periodStart),
  };
}

async function getUsageCount(userId: string, periodStart: string) {
  const { data, error } = await createAdminClient()
    .from('document_analysis_usage')
    .select('analysis_count')
    .eq('user_id', userId)
    .eq('period_start', periodStart)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return Number(data?.analysis_count ?? 0);
}

async function getPlanEntitlementsForUser(userId: string) {
  const { data: profile, error } = await createAdminClient()
    .from('profiles')
    .select('email')
    .eq('id', userId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!profile?.email) return getEntitlementsForPlan('no_active_subscription');

  const access = await resolveCommercialAccessByEmail(profile.email, userId);
  return getEntitlementsForPlan(access.planKey ?? 'no_active_subscription');
}

async function readQuota(
  userId: string,
  entitlements: PlanEntitlements,
  periodStart = getDocumentAnalysisPeriodStart(),
) {
  const currentCount = await getUsageCount(userId, periodStart);
  return buildQuotaStatus(
    entitlements.planKey,
    entitlements.monthlyDocumentAnalyses,
    currentCount,
    periodStart,
    entitlements.monthlyDocumentAnalyses === null ||
      currentCount < entitlements.monthlyDocumentAnalyses,
  );
}

export async function getCurrentUserDocumentAnalysisQuota() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) throw new Error('billing_user_required');

  return readQuota(user.id, await getCurrentUserEntitlements());
}

export async function getDocumentAnalysisQuotaForUser(userId: string) {
  return readQuota(userId, await getPlanEntitlementsForUser(userId));
}

export async function consumeDocumentAnalysisQuotaForUser(userId: string) {
  const entitlements = await getPlanEntitlementsForUser(userId);
  const periodStart = getDocumentAnalysisPeriodStart();

  const { data, error } = await createAdminClient().rpc(
    'consume_document_analysis_quota',
    {
      p_user_id: userId,
      p_period_start: periodStart,
      p_limit: entitlements.monthlyDocumentAnalyses,
    },
  );

  if (error) throw new Error(error.message);

  const result = Array.isArray(data) ? data[0] : data;
  const currentCount = Number(result?.current_count ?? 0);
  const allowed = Boolean(result?.allowed);
  const quota = buildQuotaStatus(
    entitlements.planKey,
    entitlements.monthlyDocumentAnalyses,
    currentCount,
    periodStart,
    allowed,
  );

  if (!allowed) {
    throw new Error('document_analysis_quota_reached');
  }

  return quota;
}
