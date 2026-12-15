import { getCurrentUser } from '@/lib/auth/current-user';
import { assertCurrentUserCanEditFarmData } from '@/lib/domain/farms/farm.service';
import { calculateDairyForecast } from '@/lib/domain/forecast/forecast-engine';
import type { DairyForecastInput } from '@/lib/domain/forecast/forecast.types';
import { createClient } from '@/lib/supabase/server';
import { selectAllPages } from '@/lib/supabase/select-all-pages';
import { assertDairyFarm, getMilkProductionRecords } from '../dairy-core/dairy-core.service';
import { getMilkSettlements } from '../dairy-core/dairy-commercial.service';
import { calculateDairyMargin, summarizeDairyProduction } from './dairy-analytics.rules';
import type { DairyAdvancedSnapshot, DairyAnalyticsSnapshot, DairyForecastSnapshot, UdderHealthEvent } from './dairy-analytics.types';

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;
type Row = Record<string, unknown>;

function mapUdderEvent(row: Row): UdderHealthEvent { return { id: String(row.id), farmId: String(row.farm_id), animalId: String(row.animal_id), occurredAt: String(row.occurred_at), eventKind: row.event_kind as UdderHealthEvent['eventKind'], quarter: row.quarter as UdderHealthEvent['quarter'], severity: row.severity as UdderHealthEvent['severity'], observations: String(row.observations), status: row.status as UdderHealthEvent['status'], evidenceLevel: 'observed', clinicalBoundary: 'not_a_diagnosis' }; }
function mapForecast(row: Row): DairyForecastSnapshot { return { id: String(row.id), farmId: String(row.farm_id), fiscalYear: Number(row.fiscal_year), scenario: row.scenario as DairyForecastSnapshot['scenario'], forecastInput: row.forecast_input as Record<string, unknown>, forecastOutput: row.forecast_output as Record<string, unknown>, engineVersion: String(row.engine_version), status: row.status as DairyForecastSnapshot['status'], createdAt: String(row.created_at) }; }

export async function getDairyAnalyticsSnapshot(farmId: string, client?: SupabaseClient): Promise<DairyAnalyticsSnapshot> {
  const supabase = await assertDairyFarm(farmId, client);
  const [records, settlements, expenses] = await Promise.all([
    getMilkProductionRecords(farmId, supabase),
    getMilkSettlements(farmId, supabase),
    supabase.from('transactions').select('category,total_amount').eq('farm_id', farmId).eq('type', 'expense').eq('status', 'confirmed'),
  ]);
  if (expenses.error) throw new Error(expenses.error.message);
  const confirmedRecords = records.filter((record) => record.status === 'confirmed');
  const endDate = new Date().toISOString().slice(0, 10);
  const liters = confirmedRecords.reduce((total, record) => total + record.liters, 0);
  const revenueCents = Math.round(settlements.filter((item) => item.status === 'confirmed').reduce((total, item) => total + item.totalAmount, 0) * 100);
  const feedCostCents = Math.round((expenses.data ?? []).filter((row) => row.category === 'feed').reduce((total, row) => total + Number(row.total_amount ?? 0), 0) * 100);
  const otherCostCents = Math.round((expenses.data ?? []).filter((row) => row.category !== 'feed').reduce((total, row) => total + Number(row.total_amount ?? 0), 0) * 100);
  return {
    production: summarizeDairyProduction(confirmedRecords, endDate, 1),
    margin: calculateDairyMargin({ revenueCents, feedCostCents, otherCostCents, liters }),
    confirmedRecords,
  };
}

export async function getUdderHealthEvents(farmId: string, client?: SupabaseClient) {
  const supabase = await assertDairyFarm(farmId, client);
  const rows = await selectAllPages<Row>((from, to) => supabase.from('udder_health_events').select('*').eq('farm_id', farmId).order('occurred_at', { ascending: false }).range(from, to));
  return rows.map(mapUdderEvent);
}

export async function getDairyForecastSnapshots(farmId: string, client?: SupabaseClient) {
  const supabase = await assertDairyFarm(farmId, client);
  const rows = await selectAllPages<Row>((from, to) => supabase.from('dairy_forecast_snapshots').select('*').eq('farm_id', farmId).order('created_at', { ascending: false }).range(from, to));
  return rows.map(mapForecast);
}

export async function getDairyAdvancedSnapshot(farmId: string, client?: SupabaseClient): Promise<DairyAdvancedSnapshot> {
  const supabase = await assertDairyFarm(farmId, client);
  const [analytics, udderHealthEvents, forecasts] = await Promise.all([
    getDairyAnalyticsSnapshot(farmId, supabase),
    getUdderHealthEvents(farmId, supabase),
    getDairyForecastSnapshots(farmId, supabase),
  ]);
  return { analytics, udderHealthEvents, forecasts };
}

async function writable(farmId: string) {
  await assertCurrentUserCanEditFarmData(farmId);
  const supabase = await assertDairyFarm(farmId);
  const user = await getCurrentUser();
  return { supabase, user };
}

export async function createUdderHealthEvent(farmId: string, input: { animalId: string; occurredAt: string; eventKind: UdderHealthEvent['eventKind']; quarter?: UdderHealthEvent['quarter']; severity?: UdderHealthEvent['severity']; observations: string }) {
  if (!input.observations.trim()) throw new Error('udder_health_observations_required');
  if (Number.isNaN(Date.parse(input.occurredAt))) throw new Error('udder_health_date_invalid');
  const { supabase, user } = await writable(farmId);
  const { data, error } = await supabase.from('udder_health_events').insert({ farm_id: farmId, animal_id: input.animalId, occurred_at: input.occurredAt, event_kind: input.eventKind, quarter: input.quarter || null, severity: input.severity ?? 'unknown', observations: input.observations.trim(), status: 'open', source: 'manual', evidence_level: 'observed', clinical_boundary: 'not_a_diagnosis', created_by: user.id, updated_by: user.id }).select('*').single();
  if (error) throw new Error(error.message);
  return mapUdderEvent(data as Row);
}

export async function createDairyForecastSnapshot(farmId: string, input: DairyForecastInput, confirm = false) {
  const forecast = calculateDairyForecast(input);
  const { supabase, user } = await writable(farmId);
  const { data, error } = await supabase.from('dairy_forecast_snapshots').insert({ farm_id: farmId, fiscal_year: input.fiscalYear, scenario: input.scenario, forecast_input: input, forecast_output: forecast, engine_version: forecast.engineVersion, status: confirm ? 'confirmed' : 'draft', confirmed_by: confirm ? user.id : null, confirmed_at: confirm ? new Date().toISOString() : null, created_by: user.id, updated_by: user.id }).select('*').single();
  if (error) throw new Error(error.message);
  return mapForecast(data as Row);
}
