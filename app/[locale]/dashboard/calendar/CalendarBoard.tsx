'use client';

import Link from 'next/link';
import { useMemo, useState, useTransition } from 'react';
import { Clock, Plus } from 'lucide-react';

import { createCustomCalendarEvent } from '@/app/dashboard/calendar.actions';
import type { CalendarEvent } from '@/lib/domain/calendar/calendar.types';
import type { Locale } from '@/lib/i18n/config';
import { localizePath } from '@/lib/i18n/navigation';
import { LiquidPill, LiquidSurface } from '@/components/ui/liquid';

type CalendarLabels = {
  weekdays: string[];
  weekdaysLong: string[];
  monthsLong: string[];
  noEvents: string;
  selectedDayTitle: string;
  dayEvents: string;
  addEventForDay: string;
  eventLabels: Record<string, string>;
  eventForm: {
    eventTitle: string;
    description: string;
    date: string;
    time: string;
    timePlaceholder: string;
    save: string;
    saving: string;
  };
};

type CalendarBoardProps = {
  locale: Locale;
  farmId: string;
  initialEvents: CalendarEvent[];
  monthDate: string;
  labels: CalendarLabels;
  canEdit: boolean;
};

const eventClass = {
  treatment: 'bg-success-muted text-primary',
  birth: 'bg-female/10 text-female',
  heat: 'bg-warning-muted text-warning',
  weight: 'bg-info/10 text-info',
  alert: 'bg-danger-muted text-danger',
  custom: 'bg-primary/10 text-primary',
};

const timeOptions = Array.from({ length: 48 }, (_, index) => {
  const hours = String(Math.floor(index / 2)).padStart(2, '0');
  const minutes = index % 2 === 0 ? '00' : '30';

  return `${hours}:${minutes}`;
});

function getMonthCells(date: Date) {
  const year = date.getFullYear();
  const month = date.getMonth();
  const first = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const startOffset = (first.getDay() + 6) % 7;
  const cells: Array<{ key: string; date: string | null; dayNumber: number | null }> = [];

  for (let index = 0; index < startOffset; index += 1) {
    cells.push({ key: `empty-start-${index}`, date: null, dayNumber: null });
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    const monthNumber = String(month + 1).padStart(2, '0');
    const dayNumber = String(day).padStart(2, '0');
    cells.push({
      key: `${year}-${monthNumber}-${dayNumber}`,
      date: `${year}-${monthNumber}-${dayNumber}`,
      dayNumber: day,
    });
  }

  while (cells.length % 7 !== 0) {
    cells.push({ key: `empty-end-${cells.length}`, date: null, dayNumber: null });
  }

  return cells;
}

function getTodayKey() {
  const today = new Date();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');

  return `${today.getFullYear()}-${month}-${day}`;
}

function formatSelectedDate(date: string, labels: CalendarLabels) {
  const parsed = new Date(`${date}T12:00:00`);
  const weekday = labels.weekdaysLong[(parsed.getDay() + 6) % 7];
  const month = labels.monthsLong[parsed.getMonth()];

  return `${weekday}, ${parsed.getDate()} de ${month}`;
}

function formatEventTitle(event: CalendarEvent, labels: CalendarLabels) {
  return event.title in labels.eventLabels
    ? labels.eventLabels[event.title]
    : event.title;
}

function sortEvents(events: CalendarEvent[]) {
  return [...events].sort((a, b) => {
    const aTime = a.time ?? '99:99';
    const bTime = b.time ?? '99:99';

    return aTime.localeCompare(bTime) || a.title.localeCompare(b.title);
  });
}

function calendarEventHref(locale: Locale, href: string, farmId: string) {
  const [pathname, query = ''] = href.split('?');
  const params = new URLSearchParams(query);
  params.set('farm', farmId);

  return `${localizePath(locale, pathname)}?${params.toString()}`;
}

export function CalendarBoard({
  locale,
  farmId,
  initialEvents,
  monthDate,
  labels,
  canEdit,
}: CalendarBoardProps) {
  const month = useMemo(() => new Date(`${monthDate}T12:00:00`), [monthDate]);
  const cells = useMemo(() => getMonthCells(month), [month]);
  const todayKey = getTodayKey();
  const initialSelectedDate = cells.find((cell) => cell.date === todayKey)?.date
    ?? cells.find((cell) => cell.date)?.date
    ?? todayKey;
  const [selectedDate, setSelectedDate] = useState(initialSelectedDate);
  const [events, setEvents] = useState(initialEvents);
  const [title, setTitle] = useState('');
  const [time, setTime] = useState('');
  const [description, setDescription] = useState('');
  const [isPending, startTransition] = useTransition();

  const eventsByDay = useMemo(() => {
    const grouped = new Map<string, CalendarEvent[]>();

    for (const event of events) {
      const current = grouped.get(event.date) ?? [];
      current.push(event);
      grouped.set(event.date, current);
    }

    return grouped;
  }, [events]);
  const selectedEvents = sortEvents(eventsByDay.get(selectedDate) ?? []);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!title.trim()) {
      return;
    }

    const submittedTitle = title.trim();
    const submittedDescription = description.trim();
    const submittedTime = time;

    startTransition(async () => {
      const created = await createCustomCalendarEvent({
        farmId,
        title: submittedTitle,
        description: submittedDescription,
        date: selectedDate,
        time: submittedTime,
      });

      setEvents((current) => [...current, created]);
      setTitle('');
      setTime('');
      setDescription('');
    });
  }

  return (
    <section className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <LiquidSurface className="overflow-hidden rounded-[1.75rem] border border-border bg-card shadow-sm" interactive>
        <div className="grid grid-cols-7 border-b border-border bg-muted text-center text-xs font-bold uppercase text-muted-foreground">
          {labels.weekdays.map((weekday) => (
            <div key={weekday} className="px-2 py-3">{weekday}</div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((cell) => {
            const dayEvents = cell.date ? sortEvents(eventsByDay.get(cell.date) ?? []) : [];
            const isSelected = cell.date === selectedDate;
            const isToday = cell.date === todayKey;

            return (
              <button
                key={cell.key}
                type="button"
                disabled={!cell.date}
                onClick={() => cell.date && setSelectedDate(cell.date)}
                className={`relative min-h-28 border-b border-r border-border p-2 text-left transition-colors ${
                  cell.date
                    ? 'hover:bg-muted/60 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-primary'
                    : 'cursor-default bg-muted/25'
                } ${isSelected ? 'bg-primary/8 ring-2 ring-inset ring-primary/45' : ''}`}
              >
                {cell.date ? (
                  <>
                    <span
                      className={`absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
                        isToday ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
                      }`}
                    >
                      {cell.dayNumber}
                    </span>
                    <div className="mb-2 flex min-h-7 items-center pr-8">
                      {dayEvents.length > 0 ? (
                        <LiquidPill tone="muted" className="rounded-full px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
                          {dayEvents.length}
                        </LiquidPill>
                      ) : null}
                    </div>
                    <div className="space-y-1">
                      {dayEvents.slice(0, 3).map((event) => (
                        <div
                          key={`${event.type}-${event.id}`}
                          className={`truncate rounded-lg px-2 py-1 text-[11px] font-semibold ${eventClass[event.type]}`}
                        >
                          {event.time ? `${event.time.slice(0, 5)} · ` : ''}
                          {formatEventTitle(event, labels)}
                        </div>
                      ))}
                      {dayEvents.length > 3 ? (
                        <p className="px-2 text-[10px] font-semibold text-muted-foreground">
                          +{dayEvents.length - 3}
                        </p>
                      ) : null}
                    </div>
                  </>
                ) : null}
              </button>
            );
          })}
        </div>
      </LiquidSurface>

      <aside className="rounded-[1.75rem]">
      <LiquidSurface className="rounded-[1.75rem] border border-border bg-card p-5 shadow-sm" interactive>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary/80">
          {labels.selectedDayTitle}
        </p>
        <h2 className="mt-1 text-xl font-bold text-foreground">
          {formatSelectedDate(selectedDate, labels)}
        </h2>

        <div className="mt-5">
          <p className="mb-2 text-sm font-bold text-foreground">{labels.dayEvents}</p>
          {selectedEvents.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-border bg-muted/35 p-4 text-sm text-muted-foreground">
              {labels.noEvents}
            </p>
          ) : (
            <div className="grid gap-2">
              {selectedEvents.map((event) => (
                <Link
                  key={`${event.type}-${event.id}`}
                  href={calendarEventHref(locale, event.href, farmId)}
                  className={`rounded-2xl px-3 py-2 text-sm font-semibold ${eventClass[event.type]}`}
                >
                  <span className="flex items-center gap-2">
                    {event.time ? (
                      <span className="inline-flex items-center gap-1 text-xs">
                        <Clock className="h-3.5 w-3.5" />
                        {event.time.slice(0, 5)}
                      </span>
                    ) : null}
                    <span>{formatEventTitle(event, labels)}</span>
                  </span>
                  {event.description ? (
                    <span className="mt-1 block text-xs font-normal opacity-80">
                      {event.description}
                    </span>
                  ) : null}
                </Link>
              ))}
            </div>
          )}
        </div>

        {canEdit ? <form onSubmit={handleSubmit} className="mt-6 rounded-3xl border border-border bg-background p-4">
          <p className="mb-4 flex items-center gap-2 text-sm font-bold text-foreground">
            <Plus className="h-4 w-4" />
            {labels.addEventForDay}
          </p>
          <div className="grid gap-3">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-muted-foreground">
                {labels.eventForm.eventTitle}
              </span>
              <input
                required
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                className="h-10 w-full rounded-2xl border border-input bg-card px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/25"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-muted-foreground">
                  {labels.eventForm.date}
                </span>
                <input
                  type="date"
                  value={selectedDate}
                  readOnly
                  className="h-10 w-full rounded-2xl border border-border bg-muted px-3 text-sm text-muted-foreground"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-muted-foreground">
                  {labels.eventForm.time}
                </span>
                <input
                  type="time"
                  list="calendar-time-options"
                  step="300"
                  value={time}
                  onChange={(event) => setTime(event.target.value)}
                  placeholder={labels.eventForm.timePlaceholder}
                  className="h-10 w-full rounded-2xl border border-input bg-card px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/25"
                />
                <datalist id="calendar-time-options">
                  {timeOptions.map((option) => (
                    <option key={option} value={option} />
                  ))}
                </datalist>
              </label>
            </div>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-muted-foreground">
                {labels.eventForm.description}
              </span>
              <textarea
                rows={3}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                className="w-full rounded-2xl border border-input bg-card px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/25"
              />
            </label>
          </div>
          <button
            type="submit"
            disabled={isPending || !title.trim()}
            className="mt-4 h-10 w-full rounded-full bg-primary px-4 text-sm font-bold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {isPending ? labels.eventForm.saving : labels.eventForm.save}
          </button>
        </form> : null}
      </LiquidSurface>
      </aside>
    </section>
  );
}
