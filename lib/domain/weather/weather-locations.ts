import { GALICIA_MUNICIPALITIES } from '@/lib/domain/territory/galicia-municipalities';

export type WeatherLocation = {
  id: string;
  label: string;
  province: string;
  latitude: number;
  longitude: number;
};

function toWeatherLocation(municipality: (typeof GALICIA_MUNICIPALITIES)[number]): WeatherLocation {
  return {
    id: municipality.id,
    label: municipality.name,
    province: municipality.province,
    latitude: municipality.latitude,
    longitude: municipality.longitude,
  };
}

/** Compatibility export for server-only consumers; the source is the territorial catalogue. */
export const WEATHER_LOCATIONS = GALICIA_MUNICIPALITIES.map(toWeatherLocation);

export function getWeatherLocation(locationId: string) {
  return WEATHER_LOCATIONS.find((location) => location.id === locationId) ?? null;
}
