import { NextResponse } from 'next/server';

import { getOfflineFarmSnapshot, OfflineSnapshotAccessError } from '@/lib/offline/offline-snapshot.server';
import { defaultLocale, isLocale } from '@/lib/i18n/config';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const farmId = url.searchParams.get('farmId')?.trim() ?? '';
  const localeParam = url.searchParams.get('locale');
  const locale = localeParam == null ? defaultLocale : localeParam;

  if (!uuidPattern.test(farmId) || !isLocale(locale)) {
    return NextResponse.json({ error: 'invalid_snapshot_request' }, { status: 422 });
  }

  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();

  if (error || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const snapshot = await getOfflineFarmSnapshot(farmId, locale);

    return NextResponse.json(
      { snapshot },
      {
        headers: {
          'Cache-Control': 'private, no-store',
        },
      },
    );
  } catch (snapshotError) {
    if (snapshotError instanceof OfflineSnapshotAccessError) {
      return NextResponse.json({ error: 'Farm not found or unauthorized' }, { status: 403 });
    }

    console.error('[gandeo:offline-snapshot] failed to capture snapshot', snapshotError);
    return NextResponse.json({ error: 'snapshot_unavailable' }, { status: 503 });
  }
}
