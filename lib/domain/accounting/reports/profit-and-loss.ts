import type { FinancialReadModel } from './financial-report.types.ts';
import { statementLine, sumType } from './statement-utils.ts';

export function buildProfitAndLoss(model: FinancialReadModel) {
  const revenueCents = sumType(model.lines, 'income');
  const expensesCents = sumType(model.lines, 'expense');
  const comparisonRevenue = sumType(model.comparisonLines, 'income');
  const comparisonExpenses = sumType(model.comparisonLines, 'expense');
  return {
    revenueCents,
    expensesCents,
    profitCents: revenueCents - expensesCents,
    lines: [
      statementLine('I', 'Ingresos', revenueCents, comparisonRevenue),
      statementLine('G', 'Gastos', expensesCents, comparisonExpenses),
      statementLine(
        'R',
        'Resultado',
        revenueCents - expensesCents,
        comparisonRevenue - comparisonExpenses,
      ),
    ],
  };
}
