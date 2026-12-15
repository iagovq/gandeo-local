import { recordAuditEvent } from '@/lib/domain/audit/audit.service';
import { getOperationalUnitsForFarm } from '@/lib/domain/operations/operations.service';
import { getOpenMeteoWeather, type OpenMeteoWeatherResult } from '@/lib/domain/weather/open-meteo';
import { getWeatherLocation } from '@/lib/domain/weather/weather-locations';
import { getPasturesForFarm } from '@/lib/domain/pastures/pasture.service';
import { getPastureCoordinates } from '@/lib/domain/pastures/pasture-coordinates';
import type { WeatherLocationPreference, WeatherSourceKind, WeatherSummary } from '@/lib/domain/weather/weather.types';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

const WEATHER_SOURCE_KINDS = ['open_meteo'] as const;

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;
type WeatherSource = {
  id: string;
  source_kind: WeatherSourceKind;
  name: string;
  source_code: string | null;
  distance_km: string | number | null;
  latitude: string | number | null;
  longitude: string | number | null;
  metadata: Record<string, unknown> | null;
  updated_at: string | null;
};

function number(value: string | number | null | undefined) {
  if (value == null || value === '') return null;
  const parsed = Number(String(value).replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : null;
}

function emptyWeatherSummary(status: WeatherSummary['status'], message: string | null = null): WeatherSummary {
  return { status, sourceKind: null, sourceName: null, stationCode: null, distanceKm: null, fetchedAt: null, latest: null, precipitation7dMm: null, precipitation30dMm: null, message };
}

function mapWeatherLocationPreference(source: WeatherSource): WeatherLocationPreference | null {
  const latitude = number(source.latitude);
  const longitude = number(source.longitude);
  if (latitude == null || longitude == null) return null;
  const metadata = source.metadata ?? {};
  return {
    locationId: typeof metadata.locationId === 'string' ? metadata.locationId : 'manual',
    label: typeof metadata.locationLabel === 'string' ? metadata.locationLabel : source.name,
    province: typeof metadata.province === 'string' ? metadata.province : null,
    latitude,
    longitude,
  };
}

async function getFarmWeatherSource(farmId: string, supabase: SupabaseClient) {
  const { data, error } = await supabase.from('weather_sources')
    .select('id,source_kind,name,source_code,distance_km,latitude,longitude,metadata,updated_at')
    .eq('farm_id', farmId).is('operational_unit_id', null).in('source_kind', WEATHER_SOURCE_KINDS).eq('enabled', true).eq('is_primary', true)
    .order('updated_at', { ascending: false }).limit(1);
  if (error) throw new Error(error.message);
  return (data?.[0] as WeatherSource | undefined) ?? null;
}

async function getUnitWeatherSource(farmId: string, operationalUnitId: string, supabase: SupabaseClient) {
  const { data, error } = await supabase.from('weather_sources')
    .select('id,source_kind,name,source_code,distance_km,latitude,longitude,metadata,updated_at')
    .eq('farm_id', farmId).eq('operational_unit_id', operationalUnitId).in('source_kind', WEATHER_SOURCE_KINDS).eq('enabled', true)
    .order('updated_at', { ascending: false }).limit(1);
  if (error) throw new Error(error.message);
  return (data?.[0] as WeatherSource | undefined) ?? null;
}

async function readStoredWeatherSummary(farmId: string, source: WeatherSource, supabase: SupabaseClient) {
  const { data: observations, error } = await supabase.from('weather_observations')
    .select('observed_at,precipitation_mm,temperature_c,humidity_percent')
    .eq('farm_id', farmId).eq('weather_source_id', source.id)
    .order('observed_at', { ascending: false }).limit(744);
  if (error) throw new Error(error.message);

  const rows = observations ?? [];
  const latest = rows[0];
  if (!latest) return null;

  const now = Date.now();
  const sevenDays = now - 7 * 24 * 60 * 60 * 1000;
  const thirtyDays = now - 30 * 24 * 60 * 60 * 1000;
  const freshnessAt = source.source_kind === 'open_meteo' ? source.updated_at ?? latest.observed_at : latest.observed_at;
  return {
    status: now - new Date(freshnessAt).getTime() <= 3 * 60 * 60 * 1000 ? 'available' : 'stale',
    sourceKind: source.source_kind,
    sourceName: source.name,
    stationCode: source.source_code,
    distanceKm: source.distance_km == null ? null : Number(source.distance_km),
    fetchedAt: latest.observed_at,
    latest: { observedAt: latest.observed_at, precipitationMm: latest.precipitation_mm == null ? null : Number(latest.precipitation_mm), temperatureC: latest.temperature_c == null ? null : Number(latest.temperature_c), humidityPercent: latest.humidity_percent == null ? null : Number(latest.humidity_percent) },
    precipitation7dMm: rows.filter((row) => new Date(row.observed_at).getTime() >= sevenDays).reduce((sum, row) => sum + Number(row.precipitation_mm ?? 0), 0),
    precipitation30dMm: rows.filter((row) => new Date(row.observed_at).getTime() >= thirtyDays).reduce((sum, row) => sum + Number(row.precipitation_mm ?? 0), 0),
    message: null,
  } satisfies WeatherSummary;
}

export async function getOpenMeteoObservationsForLocation(input: { latitude: number; longitude: number }): Promise<WeatherSummary> {
  try {
    return (await getOpenMeteoWeather(input)).summary;
  } catch (error) {
    return { ...emptyWeatherSummary('unavailable', error instanceof Error ? error.message : 'open_meteo_unavailable'), fetchedAt: new Date().toISOString() };
  }
}

async function getWeatherForCoordinates(input: { farmId: string; operationalUnitId?: string | null; latitude: number; longitude: number }) {
  try {
    return { result: await getOpenMeteoWeather(input), fallback: null };
  } catch (error) {
    return { result: null, fallback: { ...emptyWeatherSummary('unavailable', error instanceof Error ? error.message : 'open_meteo_unavailable'), fetchedAt: new Date().toISOString() } };
  }
}

export async function getWeatherLocationPreferenceForFarm(farmId: string): Promise<WeatherLocationPreference | null> {
  const supabase = await createClient();
  const source = await getFarmWeatherSource(farmId, supabase);
  return source ? mapWeatherLocationPreference(source) : null;
}

export async function getWeatherSummaryForFarm(farmId: string): Promise<WeatherSummary> {
  const supabase = await createClient();
  const farmSource = await getFarmWeatherSource(farmId, supabase);
  if (farmSource) {
    const stored = await readStoredWeatherSummary(farmId, farmSource, supabase);
    if (stored?.status === 'available') return stored;
    const latitude = number(farmSource.latitude);
    const longitude = number(farmSource.longitude);
    if (latitude != null && longitude != null) {
      const weather = await getWeatherForCoordinates({ farmId, latitude, longitude });
      if (weather.result) return weather.result.summary;
      if (stored) return stored;
      if (weather.fallback) return weather.fallback;
    }
    if (stored) return stored;
  }

  const units = await getOperationalUnitsForFarm(farmId);
  const unit = units.find((item) => item.centroidLat && item.centroidLng);
  if (!unit) {
    const pastures = await getPasturesForFarm(farmId, supabase);
    const pasture = pastures.find((item) => getPastureCoordinates(item));
    const coordinates = pasture ? getPastureCoordinates(pasture) : null;
    if (!coordinates) return emptyWeatherSummary('unavailable', 'operational_unit_coordinates_required');
    const weather = await getWeatherForCoordinates({ farmId, latitude: coordinates.lat, longitude: coordinates.lng });
    if (weather.result) return weather.result.summary;
    if (weather.fallback) return weather.fallback;
    return emptyWeatherSummary('unavailable', 'open_meteo_unavailable');
  }

  const unitSource = await getUnitWeatherSource(farmId, unit.id, supabase);
  const stored = unitSource ? await readStoredWeatherSummary(farmId, unitSource, supabase) : null;
  if (stored?.status === 'available') return stored;
  const weather = await getWeatherForCoordinates({ farmId, operationalUnitId: unit.id, latitude: Number(unit.centroidLat), longitude: Number(unit.centroidLng) });
  if (weather.result) return weather.result.summary;
  if (stored) return stored;
  if (weather.fallback) return weather.fallback;
  return emptyWeatherSummary('unavailable', 'open_meteo_unavailable');
}

function normalizeText(value: string | null | undefined) {
  const normalized = value?.trim();
  return normalized || null;
}

function normalizeCoordinate(value: number, min: number, max: number) {
  return Number.isFinite(value) && value >= min && value <= max ? Number(value.toFixed(7)) : null;
}

export async function saveWeatherLocationForFarm(input: { farmId: string; locationId: string; locationLabel?: string | null; latitude?: number | null; longitude?: number | null }) {
  const supabase = await createClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError) throw new Error(userError.message);
  if (!userData.user) throw new Error('Authentication required');

  const isManual = input.locationId === 'manual';
  const preset = isManual ? null : getWeatherLocation(input.locationId);
  if (!isManual && !preset) throw new Error('weather_location_unknown');
  const manualLabel = normalizeText(input.locationLabel);
  const latitude = preset?.latitude ?? normalizeCoordinate(Number(input.latitude), -90, 90);
  const longitude = preset?.longitude ?? normalizeCoordinate(Number(input.longitude), -180, 180);
  const label = preset?.label ?? manualLabel;
  if (!label) throw new Error('weather_location_required');
  if (latitude == null || longitude == null) throw new Error('weather_coordinates_invalid');

  const { error: clearError } = await supabase.from('weather_sources')
    .update({ is_primary: false, updated_at: new Date().toISOString() })
    .eq('farm_id', input.farmId).is('operational_unit_id', null).in('source_kind', WEATHER_SOURCE_KINDS);
  if (clearError) throw new Error(clearError.message);

  const { data: source, error: sourceError } = await supabase.from('weather_sources').insert({
    farm_id: input.farmId,
    operational_unit_id: null,
    source_kind: 'open_meteo',
    source_code: 'forecast',
    name: `Open-Meteo · ${label}`,
    latitude,
    longitude,
    distance_km: null,
    is_primary: true,
    enabled: true,
    metadata: { scope: 'farm', locationId: preset?.id ?? 'manual', locationLabel: label, province: preset?.province ?? null, sourceLabel: 'Open-Meteo · estimación' },
    created_by: userData.user.id,
  }).select('id').single();
  if (sourceError || !source) throw new Error(sourceError?.message ?? 'weather_location_save_failed');

  await recordAuditEvent({
    farmId: input.farmId,
    actorUserId: userData.user.id,
    action: 'weather.location_configured',
    entityType: 'weather_source',
    entityId: String(source.id),
    metadata: { locationId: preset?.id ?? 'manual', locationLabel: label, latitude, longitude, sourceKind: 'open_meteo' },
  });

  return { locationId: preset?.id ?? 'manual', label, province: preset?.province ?? null, latitude, longitude } satisfies WeatherLocationPreference;
}

async function persistOpenMeteoResult(admin: ReturnType<typeof createAdminClient>, farmId: string, sourceId: string, result: OpenMeteoWeatherResult) {
  const { error: observationsError } = await admin.from('weather_observations').upsert(
    result.observations.map((observation) => ({
      farm_id: farmId,
      weather_source_id: sourceId,
      observed_at: observation.observedAt,
      precipitation_mm: observation.precipitationMm,
      temperature_c: observation.temperatureC,
      humidity_percent: observation.humidityPercent,
      raw_payload: { source: 'open_meteo', estimate: true },
      created_by: null,
    })),
    { onConflict: 'weather_source_id,observed_at' },
  );
  if (observationsError) throw new Error(observationsError.message);

  const { error: sourceError } = await admin.from('weather_sources').update({ source_code: 'forecast', name: result.summary.sourceName ?? 'Open-Meteo · estimación', distance_km: null, updated_at: result.summary.fetchedAt }).eq('id', sourceId).eq('farm_id', farmId);
  if (sourceError) throw new Error(sourceError.message);
}

export async function syncWeatherForFarms() {
  const admin = createAdminClient();
  const { data: farms, error } = await admin.from('farms').select('id').is('deleted_at', null);
  if (error) throw new Error(error.message);
  let synced = 0;

  for (const farm of farms ?? []) {
    const { data: farmSources } = await admin.from('weather_sources')
      .select('id,source_kind,latitude,longitude').eq('farm_id', farm.id).is('operational_unit_id', null).in('source_kind', WEATHER_SOURCE_KINDS).eq('enabled', true).eq('is_primary', true);
    for (const source of farmSources ?? []) {
      const latitude = number(source.latitude);
      const longitude = number(source.longitude);
      if (latitude == null || longitude == null) continue;

      try {
        await persistOpenMeteoResult(admin, farm.id, source.id, await getOpenMeteoWeather({ latitude, longitude }));
        synced += 1;
      } catch {
        // External weather failures must not stop the rest of the farm sync.
      }
    }

    const { data: units } = await admin.from('operational_units').select('id,centroid_lat,centroid_lng').eq('farm_id', farm.id).not('centroid_lat', 'is', null).not('centroid_lng', 'is', null);
    for (const unit of units ?? []) {
      const latitude = Number(unit.centroid_lat);
      const longitude = Number(unit.centroid_lng);
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) continue;
      try {
        const result = await getOpenMeteoWeather({ latitude, longitude });
        const { data: source, error: sourceError } = await admin.from('weather_sources').upsert({ farm_id: farm.id, operational_unit_id: unit.id, source_kind: 'open_meteo', source_code: 'forecast', name: result.summary.sourceName ?? 'Open-Meteo · estimación', latitude, longitude, distance_km: null, enabled: true, metadata: { scope: 'operational_unit', sourceLabel: 'Open-Meteo · estimación' }, created_by: null }, { onConflict: 'farm_id,operational_unit_id,source_kind,source_code' }).select('id').single();
        if (sourceError || !source) continue;
        await persistOpenMeteoResult(admin, farm.id, source.id, result);
        synced += 1;
      } catch {
        // External weather failures must not stop the rest of the unit sync.
      }
    }
  }
  return { farms: farms?.length ?? 0, synced };
}
