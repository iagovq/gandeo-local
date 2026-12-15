import { ArrowUpRight, CalendarDays, Clock } from 'lucide-react';

import { DashboardContextLink } from '@/components/navigation/DashboardContextLink';
import { getUpcomingCalendarEvents } from '@/lib/domain/calendar/calendar-preview';
import type { CalendarEvent } from '@/lib/domain/calendar/calendar.types';
import type { Locale } from '@/lib/i18n/config';
import { getTodayInputValue } from '@/lib/i18n/date';
import { localizePath } from '@/lib/i18n/navigation';
import type { Messages } from '@/lib/i18n/request';

export type CalendarPreviewLabels = Messages['dashboard']['calendar']['preview'] & {
  eventLabels: Messages['dashboard']['calendar']['eventLabels'];
};

const eventTone: Record<CalendarEvent['type'], string> = {
  treatment: 'bg-success-muted text-primary',
  birth: 'bg-female/10 text-female',
  heat: 'bg-warning-muted text-warning',
  weight: 'bg-info/10 text-info',
  alert: 'bg-danger-muted text-danger',
  custom: 'bg-primary/10 text-primary',
};

function formatEventDate(date: string, locale: Locale) {
  return new Intl.DateTimeFormat(locale === 'gl' ? 'gl-ES' : 'es-ES', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'Europe/Madrid',
  }).format(new Date(`${date}T12:00:00Z`));
}

function formatEventType(event: CalendarEvent, labels: CalendarPreviewLabels) {
  const eventLabels = labels.eventLabels as Record<string, string>;
  return eventLabels[event.type] ?? eventLabels[event.title] ?? event.type;
}

function formatEventTitle(event: CalendarEvent, labels: CalendarPreviewLabels) {
  const eventLabels = labels.eventLabels as Record<string, string>;
  return eventLabels[event.title] ?? event.title;
}

function replaceCount(template: string, count: number) {
  return template.replace('{count}', String(count));
}

export function CalendarPreview({
  locale,
  farmId,
  events,
  labels,
  unavailable = false,
  href,
}: {
  locale: Locale;
  farmId: string;
  events: readonly CalendarEvent[];
  labels: CalendarPreviewLabels;
  unavailable?: boolean;
  href?: string;
}) {
  const upcomingEvents = unavailable ? [] : getUpcomingCalendarEvents(events, getTodayInputValue(), 99);
  const visibleEvents = upcomingEvents.slice(0, 4);
  const sourceHref = `${localizePath(locale, '/dashboard')}?farm=${encodeURIComponent(farmId)}`;
  const returnParams = new URLSearchParams({ farm: farmId, returnTo: sourceHref });
  const calendarHref = href ?? `${localizePath(locale, '/dashboard/calendar')}?${returnParams.toString()}`;

  return (
    <DashboardContextLink
      href={calendarHref}
      returnTo={sourceHref}
      prefetch
      className="group block min-w-0 rounded-[2rem] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
    >
      <section className="gandeo-surface relative min-w-0 overflow-hidden rounded-[2rem] border border-border bg-card p-5 shadow-sm transition duration-300 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lg md:p-7">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-primary via-accent to-info opacity-80" />
        <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-primary/12 text-primary ring-1 ring-inset ring-primary/15">
              <CalendarDays className="h-6 w-6" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary/80">{labels.title}</p>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">{labels.description}</p>
            </div>
          </div>
          <ArrowUpRight className="h-5 w-5 shrink-0 text-muted-foreground transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary" aria-hidden="true" />
        </div>

        {unavailable ? (
          <p className="mt-6 rounded-2xl border border-warning/30 bg-warning-muted p-4 text-sm font-medium text-warning">
            {labels.unavailable}
          </p>
        ) : upcomingEvents.length === 0 ? (
          <p className="mt-6 rounded-2xl border border-dashed border-border bg-background/50 p-4 text-sm text-muted-foreground">
            {labels.noUpcoming}
          </p>
        ) : (
          <div className="mt-6 grid min-w-0 gap-2 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <span className="inline-flex rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary">
                {replaceCount(labels.upcoming, upcomingEvents.length)}
              </span>
            </div>
            {visibleEvents.map((event) => (
              <div
                key={`${event.type}-${event.id}`}
                className="min-w-0 rounded-2xl border border-border bg-background/65 p-3 transition-colors group-hover:border-primary/20"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${eventTone[event.type].split(' ')[0]}`} aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-muted-foreground">
                      <span>{formatEventDate(event.date, locale)}</span>
                      {event.time ? (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          {event.time.slice(0, 5)}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 truncate text-sm font-bold text-foreground">{formatEventTitle(event, labels)}</p>
                    <span className={`mt-2 inline-flex max-w-full truncate rounded-full px-2 py-0.5 text-[10px] font-bold ${eventTone[event.type]}`}>
                      {formatEventType(event, labels)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
            {upcomingEvents.length > visibleEvents.length ? (
              <p className="sm:col-span-2 text-xs font-semibold text-muted-foreground">
                {replaceCount(labels.more, upcomingEvents.length - visibleEvents.length)}
              </p>
            ) : null}
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <span className="text-sm font-bold text-primary">{labels.open}</span>
          <span className="text-xs font-semibold text-muted-foreground transition group-hover:text-foreground">
            {upcomingEvents.length > 0 ? replaceCount(labels.upcoming, upcomingEvents.length) : null}
          </span>
        </div>
      </section>
    </DashboardContextLink>
  );
}
