export type WeatherStatus = 'available' | 'stale' | 'unavailable' | 'not_configured';
export type WeatherSourceKind = 'open_meteo' | 'station' | 'manual';

export type WeatherObservation = {
  observedAt: string;
  precipitationMm: number | null;
  temperatureC: number | null;
  humidityPercent: number | null;
};

export type WeatherSummary = {
  status: WeatherStatus;
  sourceKind: WeatherSourceKind | null;
  sourceName: string | null;
  stationCode: string | null;
  distanceKm: number | null;
  fetchedAt: string | null;
  latest: WeatherObservation | null;
  precipitation7dMm: number | null;
  precipitation30dMm: number | null;
  message: string | null;
};

export type WeatherLocationPreference = {
  locationId: string;
  label: string;
  province: string | null;
  latitude: number;
  longitude: number;
};
