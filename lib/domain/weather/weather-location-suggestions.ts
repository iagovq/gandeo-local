import { findGaliciaMunicipality, getNearbyGaliciaMunicipalities, normalizeTerritoryName } from '@/lib/domain/territory/galicia-municipalities';
import { getWeatherLocation, type WeatherLocation } from '@/lib/domain/weather/weather-locations';
import type { WeatherLocationPreference } from '@/lib/domain/weather/weather.types';

export type WeatherLocationSuggestion = WeatherLocation & {
  kind: 'farm' | 'nearby' | 'pasture' | 'saved';
  distanceKm: number | null;
};

type FarmContext = {
  municipality: string | null;
  province: string | null;
};

type PastureContext = {
  municipality: string | null;
  province: string | null;
  centroidLat: string | number | null;
  centroidLng: string | number | null;
};

function numberOrNull(value: string | number | null | undefined) {
  if (value == null || value === '') return null;
  const parsed = Number(String(value).replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : null;
}

export function distanceKm(first: { latitude: number; longitude: number }, second: { latitude: number; longitude: number }) {
  const earthRadiusKm = 6371;
  const latitudeDelta = (second.latitude - first.latitude) * Math.PI / 180;
  const longitudeDelta = (second.longitude - first.longitude) * Math.PI / 180;
  const latitude = (first.latitude + second.latitude) / 2 * Math.PI / 180;
  const x = longitudeDelta * Math.cos(latitude);
  const y = latitudeDelta;
  return Math.round(earthRadiusKm * Math.sqrt(x * x + y * y) * 10) / 10;
}

function toSuggestion(location: WeatherLocation, kind: WeatherLocationSuggestion['kind'], distance: number | null): WeatherLocationSuggestion {
  return { ...location, kind, distanceKm: distance };
}

function addUnique(target: WeatherLocationSuggestion[], suggestion: WeatherLocationSuggestion) {
  if (!target.some((item) => item.id === suggestion.id)) target.push(suggestion);
}

export function getWeatherLocationSuggestions(input: {
  farm: FarmContext;
  pastures: readonly PastureContext[];
  currentLocation?: WeatherLocationPreference | null;
}): WeatherLocationSuggestion[] {
  const suggestions: WeatherLocationSuggestion[] = [];
  const farmMunicipality = findGaliciaMunicipality(input.farm);
  const farmLocation = farmMunicipality ? getWeatherLocation(farmMunicipality.id) : null;

  if (farmLocation) addUnique(suggestions, toSuggestion(farmLocation, 'farm', 0));

  const geolocatedPastures = input.pastures
    .map((pasture) => {
      const municipality = findGaliciaMunicipality(pasture);
      const latitude = numberOrNull(pasture.centroidLat);
      const longitude = numberOrNull(pasture.centroidLng);
      return municipality && latitude != null && longitude != null
        ? { municipality, latitude, longitude }
        : null;
    })
    .filter((value): value is { municipality: NonNullable<ReturnType<typeof findGaliciaMunicipality>>; latitude: number; longitude: number } => Boolean(value));

  const pastureAnchor = geolocatedPastures[0];
  if (!farmLocation && pastureAnchor) {
    const location = getWeatherLocation(pastureAnchor.municipality.id);
    if (location) addUnique(suggestions, toSuggestion(location, 'pasture', distanceKm({ latitude: pastureAnchor.latitude, longitude: pastureAnchor.longitude }, location)));
  }

  const anchor = farmMunicipality ?? pastureAnchor?.municipality ?? null;
  if (anchor) {
    const anchorLocation = getWeatherLocation(anchor.id);
    for (const municipality of getNearbyGaliciaMunicipalities(anchor)) {
      const location = getWeatherLocation(municipality.id);
      if (!location) continue;
      addUnique(suggestions, toSuggestion(location, 'nearby', anchorLocation ? distanceKm(anchorLocation, location) : null));
    }
  }

  if (input.currentLocation && !suggestions.some((item) => item.id === input.currentLocation?.locationId)) {
    const savedCatalogLocation = getWeatherLocation(input.currentLocation.locationId);
    if (savedCatalogLocation) {
      addUnique(suggestions, toSuggestion(savedCatalogLocation, 'saved', farmLocation ? distanceKm(farmLocation, savedCatalogLocation) : null));
    }
  }

  return suggestions.slice(0, 6);
}

export function isSameTerritory(first: { municipality?: string | null; province?: string | null }, second: { municipality?: string | null; province?: string | null }) {
  return normalizeTerritoryName(first.municipality) === normalizeTerritoryName(second.municipality)
    && normalizeTerritoryName(first.province) === normalizeTerritoryName(second.province);
}
