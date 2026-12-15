'use server';

import { assertCurrentUserFeature } from '@/lib/billing/entitlements';
import { enforceRateLimit } from '@/lib/rate-limit/rate-limit.service';
import { createClient } from '@/lib/supabase/server';
import { buildOperationalReportForFarm } from '@/lib/domain/reports/operational-report.service';
import type { OperationalReportConfig } from '@/lib/domain/reports/operational-report.types';
import { saveOperationalReport, deleteSavedOperationalReport, type ReportRecurrence } from '@/lib/domain/reports/saved-report.service';
import type { Locale } from '@/lib/i18n/config';

export async function generateOperationalReportAction(farmId: string, config: OperationalReportConfig, locale: Locale) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Unauthorized');
  await assertCurrentUserFeature('operational_reports');
  await enforceRateLimit({ action: 'reports.operational.preview', identifiers: [user.id, farmId] });
  return buildOperationalReportForFarm(farmId, config, locale);
}

export async function saveOperationalReportAction(farmId: string, config: OperationalReportConfig, locale: Locale, recurrence: ReportRecurrence) {
  await assertCurrentUserFeature('operational_reports');
  const client = await createClient();
  const { data: { user } } = await client.auth.getUser();
  if (!user) throw new Error('Unauthorized');
  await enforceRateLimit({ action: 'reports.operational.preview', identifiers: [user.id, farmId] });
  return saveOperationalReport(farmId, config, locale, recurrence);
}
export async function deleteSavedOperationalReportAction(farmId: string, id: string) {
  await assertCurrentUserFeature('operational_reports');
  return deleteSavedOperationalReport(farmId, id);
}
