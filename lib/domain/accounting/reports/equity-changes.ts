import type { FinancialReadModel } from './financial-report.types.ts';
import { sumType } from './statement-utils.ts';

export function buildEquityChanges(model: FinancialReadModel) {
  // The read model starts at the requested period and does not contain a
  // verified opening balance. Keep that fact explicit instead of presenting
  // a fabricated zero as if it were an accounting figure.
  const openingEquityCents = null;
  const ownerMovementsCents = sumType(model.lines, 'equity');
  const resultCents =
    sumType(model.lines, 'income') - sumType(model.lines, 'expense');
  return {
    openingEquityCents,
    ownerMovementsCents,
    resultCents,
    closingEquityCents: ownerMovementsCents + resultCents,
  };
}
