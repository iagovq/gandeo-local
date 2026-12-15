import 'server-only';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { assertCurrentUserCanEditFarmData } from '@/lib/domain/farms/farm.service';
import { validateOperationalReportConfig } from './operational-report.rules';
import { operationalReportSources, type OperationalReportConfig } from './operational-report.types';
import type { Locale } from '@/lib/i18n/config';
export type ReportRecurrence = 'none' | 'weekly' | 'monthly';
export type SavedOperationalReport = { id: string; config: OperationalReportConfig; recurrence: ReportRecurrence };
export async function getSavedOperationalReports(farmId: string): Promise<SavedOperationalReport[]> {
  z.uuid().parse(farmId);
  const client = await createClient();
  const { data: { user } } = await client.auth.getUser();
  if (!user) throw new Error('Unauthorized');
  const { data, error } = await client.from('saved_operational_reports').select('id,config,recurrence')
    .eq('farm_id', farmId).eq('created_by', user.id).order('updated_at', { ascending: false }).limit(30);
  if (error) throw new Error('saved_report_unavailable');
  return (data ?? []).map((row) => ({ id: row.id, config: validateOperationalReportConfig(row.config), recurrence: z.enum(['none', 'weekly', 'monthly']).parse(row.recurrence) }));
}
export async function saveOperationalReport(farmId: string, input: unknown, locale: Locale, recurrence: ReportRecurrence) {
  z.uuid().parse(farmId);
  await assertCurrentUserCanEditFarmData(farmId);
  const config = validateOperationalReportConfig(input);
  const client = await createClient();
  const { error } = await client.rpc('save_operational_report', { p_farm_id: farmId, p_config: config,
    p_locale: z.enum(['es', 'gl']).parse(locale), p_recurrence: z.enum(['none', 'weekly', 'monthly']).parse(recurrence) });
  if (error) throw new Error('saved_report_unavailable');
  return getSavedOperationalReports(farmId);
}
export async function deleteSavedOperationalReport(farmId: string, id: string) {
  z.uuid().parse(farmId); z.uuid().parse(id);
  await assertCurrentUserCanEditFarmData(farmId);
  const client = await createClient();
  const { error } = await client.rpc('delete_saved_operational_report', { p_farm_id: farmId, p_id: id });
  if (error) throw new Error('saved_report_unavailable');
  return getSavedOperationalReports(farmId);
}

export async function getOperationalReportRuns(farmId: string) {
  z.uuid().parse(farmId);
  const client = await createClient();
  const { data: { user } } = await client.auth.getUser();
  if (!user) throw new Error('Unauthorized');
  const { data, error } = await client.from('operational_report_runs').select('id,config,status,scheduled_for,completed_at')
    .eq('farm_id', farmId).eq('created_by', user.id).in('status', ['completed', 'failed']).order('scheduled_for', { ascending: false }).limit(30);
  if (error) throw new Error('saved_report_unavailable');
  return (data ?? []).map((row) => ({ id: String(row.id), title: validateOperationalReportConfig(row.config).title, completedAt: String(row.completed_at ?? row.scheduled_for), status: row.status as 'completed' | 'failed' }));
}
export async function getOperationalReportSnapshot(farmId: string, id: string) {
  z.uuid().parse(farmId); z.uuid().parse(id);
  const client = await createClient();
  const { data: { user } } = await client.auth.getUser();
  if (!user) throw new Error('Unauthorized');
  const { data, error } = await client.from('operational_report_runs').select('id,config,result')
    .eq('id', id).eq('farm_id', farmId).eq('created_by', user.id).eq('status', 'completed').maybeSingle();
  if (error || !data) throw new Error('saved_report_not_found');
  const config = validateOperationalReportConfig(data.config);
  const result = z.object({ title: z.string(), source: z.enum(operationalReportSources), display: z.enum(['table', 'bar']),
    groupField: z.string().nullable(), columns: z.array(z.string()), rows: z.array(z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()]))).max(1000),
    totalCount: z.number().int().nonnegative(), truncated: z.boolean(), generatedAt: z.iso.datetime(), notes: z.array(z.string()),
  }).strict().parse(data.result);
  if (result.source !== config.source || JSON.stringify(result.columns) !== JSON.stringify(config.columns)) throw new Error('saved_report_invalid');
  return { id: String(data.id), config, result };
}
