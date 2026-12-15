'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';

export async function createCustomCalendarEvent(input: {
  farmId: string;
  title: string;
  description: string;
  date: string;
  time?: string;
}) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    throw new Error('Unauthorized');
  }

  const { data, error } = await supabase
    .from('custom_calendar_events')
    .insert({
      farm_id: input.farmId,
      title: input.title,
      description: input.description,
      event_date: input.date,
      event_time: input.time || null,
      created_by: user.id,
    })
    .select('id,farm_id,title,description,event_date,event_time')
    .single();

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath('/dashboard/calendar', 'page');
  revalidatePath('/[locale]/dashboard/calendar', 'page');

  return {
    id: data.id as string,
    farmId: data.farm_id as string,
    type: 'custom' as const,
    title: data.title as string,
    description: (data.description as string | null) || undefined,
    date: data.event_date as string,
    time: data.event_time as string | null,
    href: '/dashboard/calendar',
  };
}

export async function deleteCustomCalendarEvent(eventId: string) {
  const supabase = await createClient();
  const { error } = await supabase.from('custom_calendar_events').delete().eq('id', eventId);
  
  if (error) {
    throw new Error(error.message);
  }

  revalidatePath('/dashboard/calendar', 'page');
  revalidatePath('/[locale]/dashboard/calendar', 'page');
}

export async function getCalendarSyncToken(farmId: string) {
  const supabase = await createClient();
  
  const { data, error } = await supabase
    .from('farms')
    .select('calendar_token')
    .eq('id', farmId)
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return data?.calendar_token;
}
