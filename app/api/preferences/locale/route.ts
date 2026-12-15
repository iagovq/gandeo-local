import { NextResponse } from 'next/server';

import { updateCurrentUserPreferredLocale } from '@/lib/domain/farms/farm.service';
import { normalizePreferredLocale } from '@/lib/i18n/preferred-locale';

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const locale = normalizePreferredLocale(body?.locale);

  if (!locale) {
    return NextResponse.json({ error: 'invalid_locale' }, { status: 400 });
  }

  try {
    await updateCurrentUserPreferredLocale(locale);
  } catch {
    return NextResponse.json({ error: 'unauthenticated' }, { status: 401 });
  }

  return new NextResponse(null, { status: 204 });
}
