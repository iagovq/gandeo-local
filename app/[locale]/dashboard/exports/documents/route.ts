import { NextResponse } from 'next/server';

import { resolveCurrentUserCommercialAccess } from '@/lib/billing/commercial-access';
import { assertCurrentUserFeature } from '@/lib/billing/entitlements';
import { recordAuditEvent } from '@/lib/domain/audit/audit.service';
import {
  downloadDocumentFileBytes,
  getDocumentsForFarm,
} from '@/lib/domain/documents/document.service';
import { buildDocumentsZipExport } from '@/lib/domain/exports/documents-zip-export';
import { normalizeEconomyPeriod } from '@/lib/domain/economy/economy-period';
import {
  ensureCurrentUserProfile,
  getCurrentUserFarms,
  selectCurrentUserFarm,
} from '@/lib/domain/farms/farm.service';
import { isLocale, type Locale } from '@/lib/i18n/config';
import { localizePath } from '@/lib/i18n/navigation';
import { getMessages } from '@/lib/i18n/request';
import { enforceRateLimit, getClientIp } from '@/lib/rate-limit/rate-limit.service';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';

type DocumentsExportRouteProps = {
  params: Promise<{
    locale: string;
  }>;
};

function redirectTo(request: Request, path: string) {
  return NextResponse.redirect(new URL(path, request.url));
}

export async function GET(request: Request, { params }: DocumentsExportRouteProps) {
  const { locale: localeParam } = await params;

  if (!isLocale(localeParam)) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }

  const locale: Locale = localeParam;
  const exportPath = `${localizePath(locale, '/dashboard')}/exports/documents`;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;

  if (!claims) {
    return redirectTo(
      request,
      `${localizePath(locale, '/login')}?next=${encodeURIComponent(exportPath)}`,
    );
  }

  if (!(await resolveCurrentUserCommercialAccess()).allowed) {
    await supabase.auth.signOut();
    return redirectTo(
      request,
      `${localizePath(locale, '/login')}?next=${encodeURIComponent(exportPath)}&error=subscriptionRequired`,
    );
  }

  await ensureCurrentUserProfile();
  const farms = await getCurrentUserFarms();
  const requestUrl = new URL(request.url);
  const requestedFarmId = requestUrl.searchParams.get('farm');
  const period = normalizeEconomyPeriod(
    requestUrl.searchParams.get('month') ?? undefined,
    requestUrl.searchParams.get('year') ?? undefined,
  );
  const currentFarm = selectCurrentUserFarm(farms, requestedFarmId);

  if (!currentFarm) {
    return redirectTo(request, localizePath(locale, '/dashboard'));
  }

  try {
    await assertCurrentUserFeature('document_zip_export');
  } catch {
    return redirectTo(
      request,
      `${localizePath(locale, '/dashboard')}?farm=${encodeURIComponent(currentFarm.id)}&billingError=documentZipUnavailable`,
    );
  }

  try {
    await enforceRateLimit({
      action: 'document.export_zip',
      identifiers: [currentFarm.id, typeof claims.sub === 'string' ? claims.sub : null, getClientIp(request.headers)],
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'rate_limited') {
      return redirectTo(
        request,
        `${localizePath(locale, '/dashboard/economy')}?farm=${encodeURIComponent(currentFarm.id)}&exportMessage=rateLimited`,
      );
    }

    throw error;
  }

  const documents = await getDocumentsForFarm(currentFarm.id);
  const messages = getMessages(locale);
  const exportFile = await buildDocumentsZipExport({
    locale,
    labels: messages.dashboard.documentsExport,
    farmName: currentFarm.name,
    documents,
    period,
    readFile: downloadDocumentFileBytes,
  });

  await recordAuditEvent({
    farmId: currentFarm.id,
    actorUserId: typeof claims.sub === 'string' ? claims.sub : null,
    action: 'documents.zip_export_downloaded',
    entityType: 'farm',
    entityId: currentFarm.id,
    metadata: {
      format: 'zip',
      period: `${period.year}-${String(period.month).padStart(2, '0')}`,
      documentsCount: exportFile.documentsCount,
      filesCount: exportFile.filesCount,
    },
  });

  const body = exportFile.bytes.buffer.slice(
    exportFile.bytes.byteOffset,
    exportFile.bytes.byteOffset + exportFile.bytes.byteLength,
  ) as ArrayBuffer;

  return new NextResponse(body, {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${exportFile.filename}"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
