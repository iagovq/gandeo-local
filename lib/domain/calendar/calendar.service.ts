import type { CalendarEvent } from '@/lib/domain/calendar/calendar.types';
import { createClient } from '@/lib/supabase/server';
import type { SupabaseClient } from '@supabase/supabase-js';

export async function getCalendarEventsForFarm(farmId: string, customClient?: SupabaseClient): Promise<CalendarEvent[]> {
  const supabase = customClient || await createClient();
  const [treatments, breedingEvents, heats, weights, alerts, customEvents] = await Promise.all([
    supabase
      .from('treatments')
      .select('id,farm_id,description,treatment_date')
      .eq('farm_id', farmId)
      .eq('status', 'scheduled'),
    supabase
      .from('breeding_events')
      .select('id,farm_id,expected_birth_date')
      .eq('farm_id', farmId)
      .eq('status', 'confirmed')
      .not('expected_birth_date', 'is', null),
    supabase
      .from('heat_detections')
      .select('id,farm_id,detection_date')
      .eq('farm_id', farmId),
    supabase
      .from('weight_records')
      .select('id,farm_id,weight_date')
      .eq('farm_id', farmId),
    supabase
      .from('alerts')
      .select('id,farm_id,title,due_date')
      .eq('farm_id', farmId)
      .is('resolved_at', null)
      .not('due_date', 'is', null),
    supabase
      .from('custom_calendar_events')
      .select('id,farm_id,title,description,event_date,event_time')
      .eq('farm_id', farmId),
  ]);

  for (const result of [treatments, breedingEvents, heats, weights, alerts, customEvents]) {
    if (result.error) {
      throw new Error(result.error.message);
    }
  }

  return [
    ...((treatments.data ?? []).map((event) => ({
      id: event.id,
      farmId: event.farm_id,
      type: 'treatment' as const,
      title: event.description,
      date: event.treatment_date,
      href: '/dashboard',
    }))),
    ...((breedingEvents.data ?? []).map((event) => ({
      id: event.id,
      farmId: event.farm_id,
      type: 'birth' as const,
      title: 'birth',
      date: event.expected_birth_date,
      href: '/dashboard',
    }))),
    ...((heats.data ?? []).map((event) => ({
      id: event.id,
      farmId: event.farm_id,
      type: 'heat' as const,
      title: 'heat',
      date: event.detection_date,
      href: '/dashboard',
    }))),
    ...((weights.data ?? []).map((event) => ({
      id: event.id,
      farmId: event.farm_id,
      type: 'weight' as const,
      title: 'weight',
      date: event.weight_date,
      href: '/dashboard',
    }))),
    ...((alerts.data ?? []).map((event) => ({
      id: event.id,
      farmId: event.farm_id,
      type: 'alert' as const,
      title: event.title,
      date: event.due_date,
      href: '/dashboard',
    }))),
    ...((customEvents.data ?? []).map((event) => ({
      id: event.id,
      farmId: event.farm_id,
      type: 'custom' as const,
      title: event.title,
      description: event.description || undefined,
      date: event.event_date,
      time: event.event_time,
      href: '/dashboard/calendar',
    }))),
  ].filter((event) => Boolean(event.date));
}
