'use client';

import { useState } from 'react';
import { MapPinned, X } from 'lucide-react';

import { configureWeatherLocationAction } from '@/app/dashboard/actions';
import { ModalDialog } from '@/components/ui/ModalPortal';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import { pastureFieldClass, type PastureLabels } from '@/components/dashboard/PastureFormFields';
import type { Locale } from '@/lib/i18n/config';
import type { WeatherLocationSuggestion } from '@/lib/domain/weather/weather-location-suggestions';
import type { WeatherLocationPreference } from '@/lib/domain/weather/weather.types';

type WeatherLocationDialogProps = {
  locale: Locale;
  farmId: string;
  labels: PastureLabels;
  currentLocation: WeatherLocationPreference | null;
  suggestions: readonly WeatherLocationSuggestion[];
  portalContainer?: HTMLElement | null;
};

export function WeatherLocationDialog({ locale, farmId, labels, currentLocation, suggestions, portalContainer = null }: WeatherLocationDialogProps) {
  const [isOpen, setIsOpen] = useState(false);
  const selectedLocation = currentLocation?.locationId && suggestions.some((location) => location.id === currentLocation.locationId)
    ? currentLocation.locationId
    : 'manual';

  return (
    <>
      <button
        type="button"
        data-weather-configure
        onClick={() => setIsOpen(true)}
        className="inline-flex h-10 items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-4 text-sm font-bold text-primary transition hover:border-primary/50 hover:bg-primary/15 focus:outline-none focus:ring-2 focus:ring-ring/30"
      >
        <MapPinned className="h-4 w-4" aria-hidden="true" />
        {labels.weatherConfigure}
      </button>

      {isOpen ? (
        <ModalDialog labelledBy="weather-location-title" onClose={() => setIsOpen(false)} portalContainer={portalContainer} panelClassName="max-w-xl">
          <header className="flex items-start justify-between gap-4 border-b border-border p-5">
            <div className="flex items-start gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary"><MapPinned className="h-5 w-5" aria-hidden="true" /></span>
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">{labels.weatherEyebrow}</p>
                <h2 id="weather-location-title" className="mt-1 text-xl font-bold text-foreground">{labels.weatherLocationTitle}</h2>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">{labels.weatherLocationText}</p>
                <p className="mt-2 text-xs leading-5 text-primary/80">{labels.weatherLocationContext}</p>
              </div>
            </div>
            <button type="button" onClick={() => setIsOpen(false)} className="gandeo-touch-target flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-muted/50 text-muted-foreground transition hover:bg-danger-muted hover:text-danger focus:outline-none focus:ring-2 focus:ring-ring" aria-label={labels.close}>
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </header>

          <form action={configureWeatherLocationAction} className="grid gap-4 p-5 sm:grid-cols-2">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="farmId" value={farmId} />
            <label className="block sm:col-span-2">
              <span className="mb-2 block text-sm font-medium text-foreground">{labels.weatherLocation}</span>
              <SearchableSelect name="locationId" defaultValue={selectedLocation} className={pastureFieldClass}>
                {suggestions.length > 0 ? (
                  <optgroup label={labels.weatherSuggestedLocations}>
                    {suggestions.map((location) => <option key={location.id} value={location.id}>{location.label} · {location.province}{location.distanceKm != null && location.distanceKm > 0 ? ` · ${location.distanceKm} km` : ''}</option>)}
                  </optgroup>
                ) : null}
                <option value="manual">{labels.weatherManualLocation}</option>
              </SearchableSelect>
            </label>
            <label className="block sm:col-span-2">
              <span className="mb-2 block text-sm font-medium text-foreground">{labels.weatherManualName}</span>
              <input name="locationLabel" defaultValue={currentLocation?.locationId === 'manual' ? currentLocation.label : ''} placeholder={labels.weatherManualNamePlaceholder} className={pastureFieldClass} />
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-foreground">{labels.weatherLatitude}</span>
              <input name="latitude" inputMode="decimal" defaultValue={currentLocation?.locationId === 'manual' ? currentLocation.latitude : ''} placeholder="42.9363" className={pastureFieldClass} />
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-foreground">{labels.weatherLongitude}</span>
              <input name="longitude" inputMode="decimal" defaultValue={currentLocation?.locationId === 'manual' ? currentLocation.longitude : ''} placeholder="-7.4157" className={pastureFieldClass} />
            </label>
            <div className="flex flex-wrap gap-2 border-t border-border pt-4 sm:col-span-2">
              <button type="submit" className="h-11 rounded-full bg-primary px-6 text-sm font-bold text-primary-foreground transition hover:bg-primary/90">{labels.weatherSaveLocation}</button>
              <button type="button" onClick={() => setIsOpen(false)} className="h-11 rounded-full border border-border bg-background px-6 text-sm font-semibold text-foreground transition hover:bg-muted">{labels.cancel}</button>
            </div>
          </form>
        </ModalDialog>
      ) : null}
    </>
  );
}
