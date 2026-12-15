import { NextResponse } from 'next/server';
import { getCalendarEventsForFarm } from '@/lib/domain/calendar/calendar.service';
import {
  enforceRateLimit,
  getClientIp,
  RateLimitUnavailableError,
} from '@/lib/rate-limit/rate-limit.service';
import { createAdminClient } from '@/lib/supabase/admin';

function formatICSDate(dateStr: string) {
  // Format: YYYYMMDD
  return dateStr.replace(/-/g, '');
}

function formatICSDateTime(dateStr: string, timeStr: string) {
  return `${formatICSDate(dateStr)}T${timeStr.replace(/:/g, '').slice(0, 4)}00`;
}

function addOneHour(dateStr: string, timeStr: string) {
  const [rawHours = '0', rawMinutes = '0'] = timeStr.split(':');
  const nextHours = Number(rawHours) + 1;

  if (nextHours < 24) {
    return {
      date: dateStr,
      time: `${String(nextHours).padStart(2, '0')}:${rawMinutes.padStart(2, '0')}`,
    };
  }

  const [year, month, day] = dateStr.split('-').map(Number);
  const nextDate = new Date(Date.UTC(year, month - 1, day + 1));

  return {
    date: nextDate.toISOString().slice(0, 10),
    time: `00:${rawMinutes.padStart(2, '0')}`,
  };
}

function escapeICS(value: string) {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;
    
    if (!token || token.length !== 36) {
      return new NextResponse('Invalid token', { status: 400 });
    }

    await enforceRateLimit({
      action: 'calendar.feed',
      identifiers: [getClientIp(request.headers), token],
    });

    // Use server-only admin client to bypass RLS for token-authenticated public feed
    const supabaseAdmin = createAdminClient();

    // Get active farm by token (exclude soft-deleted farms)
    const { data: farm, error: farmError } = await supabaseAdmin
      .from('farms')
      .select('id, name')
      .eq('calendar_token', token)
      .is('deleted_at', null)
      .single();

    if (farmError || !farm) {
      return new NextResponse('Farm not found or invalid token', { status: 404 });
    }

    // Get events using the admin client
    const events = await getCalendarEventsForFarm(farm.id, supabaseAdmin);
    const safeFarmName = farm.name.replace(/[\r\n]+/g, ' ').trim();

    // Generate ICS content
    const icsContent = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      `PRODID:-//Gandeo//${safeFarmName.replace(/[^a-zA-Z0-9]/g, '')} Calendar//ES`,
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      `X-WR-CALNAME:Gandeo - ${escapeICS(safeFarmName)}`,
    ];

    const now = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

    for (const event of events) {
      // Create a unique UID for the event
      const uid = `${event.id}@gandeo.com`;
      const dateStr = formatICSDate(event.date);
      const title = escapeICS(event.title);
      const description = escapeICS(event.description || `Evento de Gandeo: ${event.type}`);

      if (event.time) {
        const end = addOneHour(event.date, event.time);
        icsContent.push(
          'BEGIN:VEVENT',
          `UID:${uid}`,
          `DTSTAMP:${now}`,
          `DTSTART:${formatICSDateTime(event.date, event.time)}`,
          `DTEND:${formatICSDateTime(end.date, end.time)}`,
          `SUMMARY:${title}`,
          `DESCRIPTION:${description}`,
          'END:VEVENT'
        );
      } else {
        // For full day events we use DTSTART;VALUE=DATE and DTEND;VALUE=DATE (end date is exclusive in iCal)
        const nextDay = new Date(event.date);
        nextDay.setDate(nextDay.getDate() + 1);
        const endStr = formatICSDate(nextDay.toISOString().slice(0, 10));

        icsContent.push(
          'BEGIN:VEVENT',
          `UID:${uid}`,
          `DTSTAMP:${now}`,
          `DTSTART;VALUE=DATE:${dateStr}`,
          `DTEND;VALUE=DATE:${endStr}`,
          `SUMMARY:${title}`,
          `DESCRIPTION:${description}`,
          'END:VEVENT'
        );
      }
    }

    icsContent.push('END:VCALENDAR');

    return new NextResponse(icsContent.join('\r\n'), {
      headers: {
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': `attachment; filename="gandeo-${farm.name.toLowerCase().replace(/ /g, '-')}.ics"`,
        'Cache-Control': 'no-cache, no-store, must-revalidate',
      },
    });
  } catch (error) {
    if (error instanceof RateLimitUnavailableError) {
      return new NextResponse('Service Unavailable', { status: 503 });
    }
    if (error instanceof Error && error.message === 'rate_limited') {
      return new NextResponse('Too Many Requests', { status: 429 });
    }
    console.error('Error generating calendar feed:', error);
    return new NextResponse('Internal Server Error', { status: 500 });
  }
}
