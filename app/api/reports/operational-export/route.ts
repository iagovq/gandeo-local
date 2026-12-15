import { NextResponse } from 'next/server';
import { renderToStream } from '@react-pdf/renderer';
import * as XLSX from '@e965/xlsx';
import { z } from 'zod';
import { OperationalReportDocument } from '@/components/pdf/OperationalReportDocument';
import { assertCurrentUserFeature } from '@/lib/billing/entitlements';
import { getCurrentUserFarms, selectCurrentUserFarm } from '@/lib/domain/farms/farm.service';
import { getOperationalReportSnapshot } from '@/lib/domain/reports/saved-report.service';
import { buildOperationalReportForFarm } from '@/lib/domain/reports/operational-report.service';
import { createClient } from '@/lib/supabase/server';
import { isLocale } from '@/lib/i18n/config';
import { getMessages } from '@/lib/i18n/request';
import { enforceRateLimit, getClientIp } from '@/lib/rate-limit/rate-limit.service';
import { securityHeaders } from '@/lib/config/security-headers';

const requestSchema = z.object({
  farmId: z.string().uuid(),
  format: z.enum(['pdf', 'xlsx']),
  locale: z.enum(['es', 'gl']),
  config: z.unknown(),
  snapshotId: z.uuid().optional(),
}).strict();

function downloadName(value: string) {
  const normalized = value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return normalized.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 72) || 'informe-gandeo';
}

function printable(value: unknown) {
  return value == null ? '' : typeof value === 'boolean' ? (value ? 'Sí' : 'No') : value;
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new NextResponse('Unauthorized', { status: 401 });

  const contentLength = Number(request.headers.get('content-length') ?? 0);
  if (contentLength > 64_000) return new NextResponse('Request too large', { status: 413 });
  const rawBody = await request.json().catch(() => null);
  const parsed = requestSchema.safeParse(rawBody);
  if (!parsed.success || !isLocale(parsed.data?.locale)) return new NextResponse('Invalid report request', { status: 400 });

  try {
    await assertCurrentUserFeature('operational_reports');
    await enforceRateLimit({ action: 'reports.operational.export', identifiers: [user.id, getClientIp(request.headers)] });
    const { farmId, format, locale, config, snapshotId } = parsed.data;
    const report = snapshotId ? (await getOperationalReportSnapshot(farmId, snapshotId)).result : await buildOperationalReportForFarm(farmId, config, locale);
    const farm = selectCurrentUserFarm(await getCurrentUserFarms(), farmId);
    if (!farm) return new NextResponse('Forbidden', { status: 403 });
    const fileName = `${downloadName(report.title)}.${format}`;

    if (format === 'xlsx') {
      const messages = getMessages(locale).dashboard.operationalReports;
      const fieldLabels = messages.fields as Record<string, string>;
      const rows: unknown[][] = [
        [report.title],
        [messages.reportFor, farm.name],
        [messages.generatedAt, new Intl.DateTimeFormat(locale === 'gl' ? 'gl-ES' : 'es-ES', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(report.generatedAt))],
        [],
        report.columns.map((column) => fieldLabels[column] ?? column),
        ...report.rows.map((row) => report.columns.map((column) => printable(row[column]))),
      ];
      if (report.notes.length) rows.push([], [messages.notesTitle], ...report.notes.map((note) => [note]));
      const sheet = XLSX.utils.aoa_to_sheet(rows);
      sheet['!cols'] = report.columns.map((column) => ({ wch: Math.max(14, Math.min(32, (fieldLabels[column] ?? column).length + 5)) }));
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, sheet, messages.sheetName);
      if (report.display === 'bar' && report.groupField) {
        const counts = new Map<string, number>();
        for (const row of report.rows) {
          const key = String(row[report.groupField] ?? '—');
          counts.set(key, (counts.get(key) ?? 0) + 1);
        }
        const valueLabels = messages.values as Record<string, string>;
        const chartRows: unknown[][] = [
          [fieldLabels[report.groupField] ?? report.groupField, messages.chartCount],
          ...[...counts.entries()].sort((left, right) => right[1] - left[1]).slice(0, 20)
            .map(([key, count]) => [valueLabels[key] ?? key, count]),
        ];
        XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(chartRows), messages.chartSheetName);
      }
      const bytes = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
      return new NextResponse(Buffer.from(bytes), {
        headers: {
          ...Object.fromEntries(securityHeaders.map(({ key, value }) => [key, value] as const)),
          'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
          'Cache-Control': 'private, no-store',
        },
      });
    }

    const messages = getMessages(locale).dashboard.operationalReports.pdf;
    const fieldLabels = getMessages(locale).dashboard.operationalReports.fields;
    const stream = await renderToStream(OperationalReportDocument({
      report,
      farmName: farm.name,
      locale,
      labels: {
        ...messages,
        fields: fieldLabels as Record<string, string>,
        values: getMessages(locale).dashboard.operationalReports.values as Record<string, string>,
        chartCount: getMessages(locale).dashboard.operationalReports.chartCount,
      },
    }));
    const readable = new ReadableStream<Uint8Array>({
      async start(controller) {
        try {
          for await (const chunk of stream) controller.enqueue(chunk as Uint8Array);
          controller.close();
        } catch (error) {
          controller.error(error);
        }
      },
    });
    return new NextResponse(readable, {
      headers: {
        ...Object.fromEntries(securityHeaders.map(({ key, value }) => [key, value] as const)),
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
        'Cache-Control': 'private, no-store',
        'Content-Security-Policy': "default-src 'self'; base-uri 'self'; frame-ancestors 'self'; object-src 'none'; upgrade-insecure-requests",
        'X-Frame-Options': 'SAMEORIGIN',
      },
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'rate_limited') return new NextResponse('Too many requests', { status: 429 });
    console.error('Operational report export failed:', error);
    return new NextResponse('Invalid report request', { status: 400 });
  }
}
