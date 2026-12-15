import type { FinancialReadModel } from './financial-report.types.ts';

export function buildCashFlow(model: FinancialReadModel) {
  const cashLines = model.lines.filter((line) => /^57/.test(line.accountCode));
  const inflowsCents = cashLines.reduce((sum, line) => sum + line.debitCents, 0);
  const outflowsCents = cashLines.reduce((sum, line) => sum + line.creditCents, 0);
  return {
    method: 'direct' as const,
    inflowsCents,
    outflowsCents,
    netCashFlowCents: inflowsCents - outflowsCents,
  };
}
