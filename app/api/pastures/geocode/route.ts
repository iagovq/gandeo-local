import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { enforceRateLimit, getClientIp } from '@/lib/rate-limit/rate-limit.service';

export const dynamic = 'force-dynamic';

type NominatimResult = {
  display_name?: unknown;
  lat?: unknown;
  lon?: unknown;
};

export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ results: [] }, { status: 401 });

  const query = new URL(request.url).searchParams.get('q')?.trim() ?? '';
  if (query.length < 3 || query.length > 160) return NextResponse.json({ results: [] });

  try {
    await enforceRateLimit({
      action: 'pasture.geocode',
      identifiers: [user.id, getClientIp(new Headers(request.headers))],
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'rate_limited') {
      return NextResponse.json({ error: 'geocode_rate_limited' }, { status: 429 });
    }

    return NextResponse.json({ error: 'service_unavailable' }, { status: 503 });
  }

  const url = new URL('https://nominatim.openstreetmap.org/search');
  url.searchParams.set('q', query);
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('limit', '5');
  url.searchParams.set('countrycodes', 'es');

  try {
    const response = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'Accept-Language': 'es,gl;q=0.9,en;q=0.8',
        'User-Agent': 'Gandeo/1.0 (https://app.gandeo.com)',
      },
      next: { revalidate: 300 },
    });
    if (!response.ok) return NextResponse.json({ results: [] }, { status: 502 });
    const payload = await response.json() as NominatimResult[];
    const results = payload.flatMap((item) => {
      const latitude = Number(item.lat);
      const longitude = Number(item.lon);
      return typeof item.display_name === 'string' && Number.isFinite(latitude) && Number.isFinite(longitude)
        ? [{ displayName: item.display_name, latitude, longitude }]
        : [];
    });
    return NextResponse.json({ results }, { headers: { 'Cache-Control': 'private, max-age=300' } });
  } catch {
    return NextResponse.json({ results: [] }, { status: 502 });
  }
}
