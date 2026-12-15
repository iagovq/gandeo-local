import type { PdfMonthlyClosingData } from '@/components/pdf/MonthlyReportDocument';
import { assertCurrentUserFeature } from '@/lib/billing/entitlements';
import { getCurrentUserFarms, selectCurrentUserFarm } from '@/lib/domain/farms/farm.service';
import { getTreatmentsForFarm } from '@/lib/domain/health/health.service';
import { getMonthlyClosingForFarm } from '@/lib/domain/reports/monthly-closing.service';
import { createClient } from '@/lib/supabase/server';

export async function getMonthlyReportData(
  farmId: string,
  month: number,
  year: number,
): Promise<PdfMonthlyClosingData> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) throw new Error('Unauthorized');

  await assertCurrentUserFeature('monthly_report');

  const farms = await getCurrentUserFarms();
  const farm = selectCurrentUserFarm(farms, farmId);
  if (!farm) throw new Error('Farm not found');

  const date = new Date(year, month - 1, 1);
  const [closing, treatments] = await Promise.all([
    getMonthlyClosingForFarm(farmId, date),
    getTreatmentsForFarm(farmId).catch(() => []),
  ]);

  const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;
  const monthTreatments = treatments.filter((treatment) =>
    treatment.treatmentDate.startsWith(monthPrefix),
  );

  return {
    farmId,
    farmName: farm.name,
    periodLabel: closing.periodLabel,
    income: closing.income,
    expenses: closing.expenses,
    balance: closing.balance,
    documentsCount: closing.documentsCount,
    confirmedTransactionsCount: closing.confirmedTransactionsCount,
    treatmentsCount: monthTreatments.length,
    confirmedTransactions: closing.confirmedTransactions,
  };
}
