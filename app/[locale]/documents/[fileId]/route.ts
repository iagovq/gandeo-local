import { NextResponse, type NextRequest } from 'next/server';

import { downloadDocumentFileById } from '@/lib/domain/documents/document.service';
import { isLocale } from '@/lib/i18n/config';

type DocumentFileRouteContext = {
  params: Promise<{
    locale: string;
    fileId: string;
  }>;
};

export async function GET(
  request: NextRequest,
  { params }: DocumentFileRouteContext,
) {
  const { locale, fileId } = await params;

  if (!isLocale(locale)) {
    return NextResponse.redirect(new URL('/es', request.url));
  }

  try {
    const { file, bytes } = await downloadDocumentFileById(fileId);
    const disposition = request.nextUrl.searchParams.get('download') === '1'
      ? 'attachment'
      : 'inline';
    const fallbackName = file.originalFilename
      .normalize('NFKD')
      .replace(/[^\x20-\x7E]/g, '')
      .replace(/["\\]/g, '_') || 'documento';

    return new NextResponse(bytes, {
      headers: {
        'Content-Type': file.mimeType || 'application/octet-stream',
        'Content-Length': String(bytes.byteLength),
        'Content-Disposition': `${disposition}; filename="${fallbackName}"; filename*=UTF-8''${encodeURIComponent(file.originalFilename)}`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return new NextResponse('Document not found', { status: 404 });
  }
}
