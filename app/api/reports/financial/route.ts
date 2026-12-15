import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

import { assertCurrentUserFeature } from '@/lib/billing/entitlements';
import { buildFinancialReportBundle, generateFinancialReportPdf, generateFinancialWorkbook } from '@/lib/domain/accounting/reports/financial-export.service';
import { getFinancialReadModel } from '@/lib/domain/accounting/reports/financial-read-model.service';
import { enforceRateLimit, getClientIp } from '@/lib/rate-limit/rate-limit.service';
import { createClient } from '@/lib/supabase/server';

const querySchema = z.object({
  entityId: z.string().uuid(),
  from: z.iso.date(),
  to: z.iso.date(),
  format: z.enum(['pdf', 'xlsx']),
  farmIds: z.array(z.string().uuid()).default([]),
});

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new NextResponse('Unauthorized', { status: 401 });
  try {
    await assertCurrentUserFeature('professional_finance');
    await enforceRateLimit({ action: 'financial.report', identifiers: [user.id, getClientIp(request.headers)] });
    const url = new URL(request.url);
    const query = querySchema.parse({
      entityId: url.searchParams.get('entityId'),
      from: url.searchParams.get('from'),
      to: url.searchParams.get('to'),
      format: url.searchParams.get('format'),
      farmIds: url.searchParams.getAll('farmId'),
    });
    const { data: allowedFarms, error } = await supabase.from('accounting_entity_farms').select('farm_id').eq('accounting_entity_id', query.entityId);
    if (error || query.farmIds.some((farmId) => !allowedFarms?.some((row) => row.farm_id === farmId))) return new NextResponse('Forbidden', { status: 403 });
    const model = await getFinancialReadModel({ accountingEntityId: query.entityId, from: query.from, to: query.to, farmIds: query.farmIds });
    const bundle = buildFinancialReportBundle(model);
    const bytes = query.format === 'pdf' ? await generateFinancialReportPdf(bundle) : generateFinancialWorkbook(bundle);
    return new NextResponse(Buffer.from(bytes), {
      headers: {
        'Content-Type': query.format === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="gandeo-informe-financiero.${query.format}"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'rate_limited') return new NextResponse('Too many requests', { status: 429 });
    return new NextResponse('Invalid report request', { status: 400 });
  }
}
