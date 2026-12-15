import type { FinancialReadModel } from './financial-report.types.ts';

export function buildTrialBalance(model: FinancialReadModel) {
  const accounts = new Map<
    string,
    { code: string; label: string; debitCents: number; creditCents: number }
  >();
  for (const line of model.lines) {
    const row = accounts.get(line.accountCode) ?? {
      code: line.accountCode,
      label: line.accountName,
      debitCents: 0,
      creditCents: 0,
    };
    row.debitCents += line.debitCents;
    row.creditCents += line.creditCents;
    accounts.set(line.accountCode, row);
  }
  const lines = [...accounts.values()]
    .map((row) => ({ ...row, balanceCents: row.debitCents - row.creditCents }))
    .sort((a, b) => a.code.localeCompare(b.code));
  return {
    lines,
    totalDebitCents: lines.reduce((sum, row) => sum + row.debitCents, 0),
    totalCreditCents: lines.reduce((sum, row) => sum + row.creditCents, 0),
  };
}
