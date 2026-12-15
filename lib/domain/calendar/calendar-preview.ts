import type { CalendarEvent } from './calendar.types';

/**
 * Returns a small, deterministic agenda slice without changing the events
 * collection received from the calendar service.
 *
 * Calendar dates are stored as Madrid-local date keys, so comparing the
 * `YYYY-MM-DD` strings avoids moving an event across a day at midnight.
 */
export function getUpcomingCalendarEvents(
  events: readonly CalendarEvent[],
  today: string,
  limit = 4,
): CalendarEvent[] {
  const safeLimit = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : 0;

  if (safeLimit === 0) return [];

  return events
    .filter((event) => event.date >= today)
    .sort((a, b) => {
      const dateOrder = a.date.localeCompare(b.date);
      if (dateOrder !== 0) return dateOrder;

      const timeOrder = (a.time ?? '99:99').localeCompare(b.time ?? '99:99');
      if (timeOrder !== 0) return timeOrder;

      const titleOrder = a.title.localeCompare(b.title);
      return titleOrder !== 0 ? titleOrder : a.id.localeCompare(b.id);
    })
    .slice(0, safeLimit);
}
