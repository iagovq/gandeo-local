'use client';

import { ChevronDown, ExternalLink, Map, MapPin, Sprout } from 'lucide-react';
import { useId, useState } from 'react';

import { DashboardContextLink } from '@/components/navigation/DashboardContextLink';
import type { Pasture } from '@/lib/domain/pastures/pasture.types';
import type { Locale } from '@/lib/i18n/config';
import type { Messages } from '@/lib/i18n/request';
import { localizePath } from '@/lib/i18n/navigation';

function replaceCount(template: string, count: number) {
  return template.replace('{count}', String(count));
}

function replaceArea(template: string, count: number, area: string) {
  return template.replace('{count}', String(count)).replace('{area}', area);
}

function formatArea(value: string | null, locale: Locale) {
  const area = Number(value);
  if (!Number.isFinite(area)) {
    return null;
  }

  return new Intl.NumberFormat(locale === 'gl' ? 'gl-ES' : 'es-ES', {
    maximumFractionDigits: 2,
  }).format(area);
}

export function PasturesPreview({
  locale,
  farmId,
  pastures,
  unavailable = false,
  labels,
}: {
  locale: Locale;
  farmId: string;
  pastures: readonly Pasture[];
  unavailable?: boolean;
  labels: Messages['dashboard']['pastures'];
}) {
  const [open, setOpen] = useState(false);
  const panelId = `pastures-preview-${useId().replace(/:/g, '')}`;
  const preview = labels.preview;
  const knownArea = pastures.reduce((total, pasture) => {
    const area = Number(pasture.areaHectares);
    return Number.isFinite(area) ? total + area : total;
  }, 0);
  const formattedArea = new Intl.NumberFormat(locale === 'gl' ? 'gl-ES' : 'es-ES', {
    maximumFractionDigits: 2,
  }).format(knownArea);
  const grazingCount = pastures.filter((pasture) => pasture.pastureStatus === 'grazing').length;
  const restingCount = pastures.filter((pasture) => pasture.pastureStatus === 'resting').length;
  const sourceHref = `${localizePath(locale, '/dashboard/tools')}?farm=${encodeURIComponent(farmId)}`;
  const returnParams = new URLSearchParams({ farm: farmId, returnTo: sourceHref });
  const href = `${localizePath(locale, '/dashboard/pastures')}?${returnParams.toString()}`;

  return (
    <section className="gandeo-surface min-w-0 overflow-hidden rounded-[2rem] border border-border bg-card shadow-sm">
      <div className="flex flex-col gap-4 p-5 md:flex-row md:items-center md:p-7">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((current) => !current)}
          className="group flex min-w-0 flex-1 items-center gap-3 text-left transition focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-ring"
        >
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-primary/12 text-primary ring-1 ring-inset ring-primary/15">
            <Map className="h-6 w-6" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-bold uppercase tracking-[0.18em] text-primary/80">{labels.eyebrow}</span>
            <span className="mt-1 block text-xl font-extrabold tracking-tight text-foreground md:text-2xl">{labels.cardTitle}</span>
            <span className="mt-2 block max-w-3xl text-sm leading-6 text-muted-foreground">{labels.cardDescription}</span>
            <span className="mt-4 flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold text-muted-foreground">
              <span>{replaceArea(preview.summary, pastures.length, formattedArea)}</span>
              {grazingCount > 0 ? <span className="text-primary">{replaceCount(preview.grazing, grazingCount)}</span> : null}
              {restingCount > 0 ? <span className="text-warning">{replaceCount(preview.resting, restingCount)}</span> : null}
            </span>
          </span>
          <ChevronDown className={`ml-auto h-5 w-5 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none ${open ? 'rotate-180 text-primary' : 'group-hover:text-primary'}`} aria-hidden="true" />
        </button>

        <DashboardContextLink
          href={href}
          returnTo={sourceHref}
          prefetch
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:self-center"
        >
          {preview.open}
          <ExternalLink className="h-4 w-4" aria-hidden="true" />
        </DashboardContextLink>
      </div>

      <div id={panelId} hidden={!open} className="border-t border-border bg-background/35 px-5 pb-5 pt-5 md:px-7 md:pb-7">
        {unavailable ? (
          <p className="rounded-2xl border border-warning/30 bg-warning-muted p-4 text-sm font-medium text-warning">{preview.unavailable}</p>
        ) : pastures.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border p-4 text-sm text-muted-foreground">{preview.empty}</p>
        ) : (
          <div className="grid gap-2 md:grid-cols-2">
            {pastures.slice(0, 6).map((pasture) => {
              const area = formatArea(pasture.areaHectares, locale);
              const location = [pasture.municipality, pasture.province].filter(Boolean).join(' · ');
              const status = pasture.pastureStatus ?? 'unknown';

              return (
                <div key={pasture.id} className="min-w-0 rounded-2xl border border-border bg-card/70 p-4">
                  <div className="flex min-w-0 items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-bold text-foreground">{pasture.name}</p>
                      <p className="mt-1 flex min-w-0 items-center gap-1.5 truncate text-xs text-muted-foreground">
                        <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        {location || labels.location}
                      </p>
                    </div>
                    <Sprout className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold">
                    {area ? <span className="rounded-full bg-primary/10 px-2.5 py-1 text-primary">{area} ha</span> : null}
                    <span className="rounded-full bg-muted px-2.5 py-1 text-muted-foreground">{labels.pastureStatusLabels[status]}</span>
                    {pasture.currentLotName ? <span className="max-w-full truncate rounded-full bg-muted px-2.5 py-1 text-muted-foreground">{pasture.currentLotName}</span> : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="mt-5 border-t border-border pt-4">
          <span className="text-sm text-muted-foreground">{pastures.length > 6 ? `+${pastures.length - 6}` : ''}</span>
        </div>
      </div>
    </section>
  );
}
