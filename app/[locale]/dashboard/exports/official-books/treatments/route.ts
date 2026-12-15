import { NextResponse } from 'next/server';

import { resolveCurrentUserCommercialAccess } from '@/lib/billing/commercial-access';
import {
  ensureCurrentUserProfile,
  getCurrentUserFarms,
  selectCurrentUserFarm,
} from '@/lib/domain/farms/farm.service';
import { generateVeterinaryTreatmentsPdfForFarm } from '@/lib/domain/reports/pdf-generation.service';
import { isLocale, type Locale } from '@/lib/i18n/config';
import { localizePath } from '@/lib/i18n/navigation';
import { createClient } from '@/lib/supabase/server';

export async function POST(request: Request, { params }: { params: Promise<{ locale: string }> }) {
  const { locale: localeParam } = await params;

  if (!isLocale(localeParam)) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }

  const locale: Locale = localeParam;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  const exportPath = `${localizePath(locale, '/dashboard')}/exports/official-books/treatments`;

  if (!claims) {
    return NextResponse.redirect(
      new URL(`${localizePath(locale, '/login')}?next=${encodeURIComponent(exportPath)}`, request.url),
    );
  }

  if (!(await resolveCurrentUserCommercialAccess()).allowed) {
    await supabase.auth.signOut();
    return NextResponse.redirect(
      new URL(`${localizePath(locale, '/login')}?next=${encodeURIComponent(exportPath)}&error=subscriptionRequired`, request.url),
    );
  }

  await ensureCurrentUserProfile();
  const farms = await getCurrentUserFarms();
  const requestedFarmId = new URL(request.url).searchParams.get('farm');
  const currentFarm = selectCurrentUserFarm(farms, requestedFarmId);

  if (!currentFarm) {
    return NextResponse.redirect(new URL(localizePath(locale, '/dashboard'), request.url));
  }

  const generated = await generateVeterinaryTreatmentsPdfForFarm(currentFarm.id, locale);

  return new NextResponse(generated.bytes, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="libro-tratamientos-${currentFarm.id}.pdf"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
