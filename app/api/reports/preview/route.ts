import React from 'react';
import { NextRequest, NextResponse } from 'next/server';
import { renderToStream } from '@react-pdf/renderer';
import { MonthlyReportDocument } from '@/components/pdf/MonthlyReportDocument';
import { getMonthlyReportData } from '@/lib/domain/reports/monthly-report-data.service';
import { createClient } from '@/lib/supabase/server';
import { isLocale } from '@/lib/i18n/config';
import { getMessages } from '@/lib/i18n/request';
import { securityHeaders } from '@/lib/config/security-headers';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const farmId = searchParams.get('farmId');
  const month = Number(searchParams.get('month'));
  const year = Number(searchParams.get('year'));
  const localeParam = searchParams.get('locale') ?? undefined;

  if (!farmId || !month || !year || !isLocale(localeParam)) {
    return new NextResponse('Missing parameters', { status: 400 });
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return new NextResponse('Unauthorized', { status: 401 });
  }

  try {
    const data = await getMonthlyReportData(farmId, month, year);
    const locale = localeParam;
    const labels = getMessages(locale).dashboard.closing.pdf;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const stream = await renderToStream(React.createElement(MonthlyReportDocument, { data, locale, labels }) as any);
    
    // Convert Node ReadableStream to Web ReadableStream
    const readable = new ReadableStream({
      async start(controller) {
        for await (const chunk of stream) {
          controller.enqueue(chunk);
        }
        controller.close();
      },
    });
    
    return new NextResponse(readable, {
      headers: {
        ...Object.fromEntries(securityHeaders.map(({ key, value }) => [key, value] as const)),
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="informe-mensual-${data.periodLabel}.pdf"`,
        'Cache-Control': 'private, no-store',
        'Content-Security-Policy': "default-src 'self'; base-uri 'self'; frame-ancestors 'self'; object-src 'none'; upgrade-insecure-requests",
        'X-Frame-Options': 'SAMEORIGIN',
      },
    });
  } catch (error) {
    console.error('Error generating PDF preview:', error);
    return new NextResponse('Internal Server Error', { status: 500 });
  }
}
