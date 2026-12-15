import type { WeatherObservation, WeatherSummary } from '@/lib/domain/weather/weather.types';

export const OPEN_METEO_BASE_URL = 'https://api.open-meteo.com/v1/forecast';
const OPEN_METEO_CUSTOMER_BASE_URL = 'https://customer-api.open-meteo.com/v1/forecast';
const REQUEST_TIMEOUT_MS = 12_000;

type OpenMeteoDaily = {
  time?: unknown;
  rain_sum?: unknown;
  precipitation_sum?: unknown;
  temperature_2m_mean?: unknown;
};

type OpenMeteoPayload = {
  daily?: OpenMeteoDaily;
};

export type OpenMeteoWeatherResult = {
  summary: WeatherSummary;
  observations: WeatherObservation[];
};

function finiteNumber(value: unknown) {
  if (value == null || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function rainfall(value: unknown) {
  const parsed = finiteNumber(value);
  return parsed == null || parsed < 0 ? null : parsed;
}

function asArray(value: unknown) {
  return Array.isArray(value) ? value : [];
}

function dateForDay(value: unknown) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T12:00:00.000Z`);
  return Number.isFinite(date.getTime()) ? date : null;
}

function totalSince(observations: WeatherObservation[], from: Date) {
  const values = observations.filter((observation) => new Date(observation.observedAt) >= from).map((observation) => observation.precipitationMm).filter((value): value is number => value != null);
  return values.length > 0 ? values.reduce((sum, value) => sum + value, 0) : null;
}

export function buildOpenMeteoUrl(input: { latitude: number; longitude: number }) {
  const apiKey = process.env.OPEN_METEO_API_KEY?.trim();
  const url = new URL(apiKey ? OPEN_METEO_CUSTOMER_BASE_URL : OPEN_METEO_BASE_URL);
  if (apiKey) url.searchParams.set('apikey', apiKey);
  url.searchParams.set('latitude', String(input.latitude));
  url.searchParams.set('longitude', String(input.longitude));
  url.searchParams.set('daily', 'rain_sum,precipitation_sum,temperature_2m_mean');
  url.searchParams.set('past_days', '30');
  url.searchParams.set('forecast_days', '1');
  url.searchParams.set('timezone', 'auto');
  return url;
}

export function parseOpenMeteoPayload(payload: unknown, fetchedAt = new Date()): OpenMeteoWeatherResult {
  const daily = payload && typeof payload === 'object' ? (payload as OpenMeteoPayload).daily : null;
  const days = asArray(daily?.time);
  const rain = asArray(daily?.rain_sum);
  const precipitationSum = asArray(daily?.precipitation_sum);
  const temperatures = asArray(daily?.temperature_2m_mean);
  const observations = days.flatMap((day, index) => {
    const observedAt = dateForDay(day);
    if (!observedAt) return [];
    return [{
      observedAt: observedAt.toISOString(),
      precipitationMm: rainfall(rain[index] ?? precipitationSum[index]),
      temperatureC: finiteNumber(temperatures[index]),
      humidityPercent: null,
    } satisfies WeatherObservation];
  });

  if (observations.length === 0) throw new Error('open_meteo_empty_data');

  const now = new Date(fetchedAt);
  const sevenDaysStart = new Date(now);
  sevenDaysStart.setUTCDate(sevenDaysStart.getUTCDate() - 7);
  sevenDaysStart.setUTCHours(0, 0, 0, 0);
  const thirtyDaysStart = new Date(now);
  thirtyDaysStart.setUTCDate(thirtyDaysStart.getUTCDate() - 30);
  thirtyDaysStart.setUTCHours(0, 0, 0, 0);
  const latest = observations[observations.length - 1];

  return {
    summary: {
      status: 'available',
      sourceKind: 'open_meteo',
      sourceName: 'Open-Meteo · estimación',
      stationCode: null,
      distanceKm: null,
      fetchedAt: now.toISOString(),
      latest,
      precipitation7dMm: totalSince(observations, sevenDaysStart),
      precipitation30dMm: totalSince(observations, thirtyDaysStart),
      message: null,
    },
    observations,
  };
}

export async function getOpenMeteoWeather(input: { latitude: number; longitude: number }): Promise<OpenMeteoWeatherResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(buildOpenMeteoUrl(input), {
      headers: { accept: 'application/json' },
      signal: controller.signal,
      cache: 'no-store',
    });
    if (!response.ok) throw new Error(`open_meteo_http_${response.status}`);
    return parseOpenMeteoPayload(await response.json());
  } finally {
    clearTimeout(timeout);
  }
}
