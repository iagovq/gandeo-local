import type {
  FinancialLine,
  StatementLine,
} from './financial-report.types.ts';

export const signedBalance = (line: FinancialLine) =>
  line.accountType === 'asset' || line.accountType === 'expense'
    ? line.debitCents - line.creditCents
    : line.creditCents - line.debitCents;

export function statementLine(
  code: string,
  label: string,
  currentCents: number,
  comparisonCents = 0,
): StatementLine {
  const varianceCents = currentCents - comparisonCents;
  return {
    code,
    label,
    currentCents,
    comparisonCents,
    varianceCents,
    variancePercent:
      comparisonCents === 0 ? null : varianceCents / Math.abs(comparisonCents),
  };
}

export const sumType = (lines: FinancialLine[], type: FinancialLine['accountType']) =>
  lines
    .filter((line) => line.accountType === type)
    .reduce((total, line) => total + signedBalance(line), 0);
