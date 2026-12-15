import { NextResponse, type NextRequest } from 'next/server';

import { getEvidenceAssetSignedUrl } from '@/lib/domain/evidence/evidence.service';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ assetId: string }> },
) {
  const { assetId } = await params;
  if (!assetId) return new NextResponse('Evidence not found', { status: 404 });

  try {
    const signedUrl = await getEvidenceAssetSignedUrl(assetId, {
      download: request.nextUrl.searchParams.get('download') === '1',
    });
    const response = NextResponse.redirect(signedUrl, 307);
    response.headers.set('Cache-Control', 'private, no-store');
    return response;
  } catch {
    return new NextResponse('Evidence not found', { status: 404 });
  }
}
