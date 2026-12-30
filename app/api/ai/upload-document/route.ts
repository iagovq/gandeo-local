import { NextResponse } from 'next/server';
import { getLocale } from '@/lib/i18n/config';
import { localizePath } from '@/lib/i18n/navigation';
import { assertCurrentUserCanEditFarmData } from '@/lib/domain/farms/farm.service';
import { uploadDocumentForFarm } from '@/lib/domain/documents/document.service';
import { enforceRateLimit, getClientIp } from '@/lib/rate-limit/rate-limit.service';

const maxDocumentFileSizeBytes = 10 * 1024 * 1024;

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const farmId = String(formData.get('farmId') ?? '').trim();
    const locale = getLocale(String(formData.get('locale') ?? 'es'));
    const file = formData.get('file');
    const notes = String(formData.get('notes') ?? '').trim();

    if (!farmId) {
      return NextResponse.json({ error: 'missing_farm_id' }, { status: 400 });
    }

    await assertCurrentUserCanEditFarmData(farmId);

    await enforceRateLimit({
      action: 'document.upload',
      identifiers: [farmId, getClientIp(request.headers)],
    });

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'fileRequired' }, { status: 400 });
    }

    if (file.size > maxDocumentFileSizeBytes) {
      return NextResponse.json({ error: 'fileTooLarge' }, { status: 413 });
    }

    const document = await uploadDocumentForFarm({
      farmId,
      file,
      title: file.name.replace(/\.[^.]+$/, '').slice(0, 140),
      documentType: 'unknown',
      notes,
    });

    const href = `${localizePath(locale, `/dashboard/documents/${document.id}`)}?farm=${encodeURIComponent(farmId)}&autoAnalyze=1&documentMessage=uploaded`;

    return NextResponse.json(
      {
        ok: true,
        document: {
          id: document.id,
          title: document.title || file.name,
          filename: file.name,
          href,
        },
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (error) {
    const code = error instanceof Error ? error.message : 'uploadError';
    if (code === 'rate_limited') {
      return NextResponse.json({ error: 'rateLimited' }, { status: 429 });
    }
    if (code === 'Authentication required') {
      return NextResponse.json({ error: 'unauthenticated' }, { status: 401 });
    }
    if (code === 'farm_permission_denied' || code === 'farm_not_found') {
      return NextResponse.json({ error: 'permission_denied' }, { status: 403 });
    }
    if (['fileRequired', 'fileTooLarge', 'fileTypeNotAllowed', 'titleTooLong'].includes(code)) {
      return NextResponse.json({ error: code }, { status: 400 });
    }
    return NextResponse.json({ error: 'uploadError' }, { status: 500 });
  }
}
