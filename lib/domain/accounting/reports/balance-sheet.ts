import type { FinancialReadModel } from './financial-report.types.ts';
import { signedBalance, statementLine, sumType } from './statement-utils.ts';

type BalanceSection = {
  lines: ReturnType<typeof statementLine>[];
  totalCents: number;
};

function buildSection(
  lines: FinancialReadModel['lines'],
  comparisonLines: FinancialReadModel['comparisonLines'],
  predicate: (line: FinancialReadModel['lines'][number]) => boolean,
): BalanceSection {
  const values = new Map<string, { label: string; currentCents: number; comparisonCents: number }>();
  for (const line of lines.filter(predicate)) {
    const current = values.get(line.accountCode) ?? {
      label: line.accountName,
      currentCents: 0,
      comparisonCents: 0,
    };
    current.currentCents += signedBalance(line);
    values.set(line.accountCode, current);
  }
  for (const line of comparisonLines.filter(predicate)) {
    const current = values.get(line.accountCode) ?? {
      label: line.accountName,
      currentCents: 0,
      comparisonCents: 0,
    };
    current.comparisonCents += signedBalance(line);
    values.set(line.accountCode, current);
  }
  const sectionLines = [...values.entries()]
    .sort(([codeA], [codeB]) => codeA.localeCompare(codeB, 'en', { numeric: true }))
    .map(([code, value]) => statementLine(code, value.label, value.currentCents, value.comparisonCents));
  return {
    lines: sectionLines,
    totalCents: sectionLines.reduce((total, line) => total + line.currentCents, 0),
  };
}

export function buildFormalBalanceSheet(model: FinancialReadModel) {
  const assetsNonCurrent = buildSection(
    model.lines,
    model.comparisonLines,
    (line) => line.accountType === 'asset' && /^2/.test(line.accountCode),
  );
  const assetsCurrent = buildSection(
    model.lines,
    model.comparisonLines,
    (line) => line.accountType === 'asset' && /^[34567]/.test(line.accountCode),
  );
  const equity = buildSection(
    model.lines,
    model.comparisonLines,
    (line) => line.accountType === 'equity',
  );
  const liabilitiesNonCurrent = buildSection(
    model.lines,
    model.comparisonLines,
    (line) => line.accountType === 'liability' && /^1[5678]/.test(line.accountCode),
  );
  const liabilitiesCurrent = buildSection(
    model.lines,
    model.comparisonLines,
    (line) => line.accountType === 'liability' && !/^1[5678]/.test(line.accountCode),
  );
  const currentResultCents = sumType(model.lines, 'income') - sumType(model.lines, 'expense');
  const comparisonResultCents =
    sumType(model.comparisonLines, 'income') - sumType(model.comparisonLines, 'expense');
  const resultLine = statementLine(
    '129R',
    'Resultado del ejercicio',
    currentResultCents,
    comparisonResultCents,
  );
  const equityWithResult = {
    lines: [...equity.lines, resultLine],
    totalCents: equity.totalCents + currentResultCents,
  };
  const totalAssetsCents = assetsNonCurrent.totalCents + assetsCurrent.totalCents;
  const totalLiabilitiesCents =
    liabilitiesNonCurrent.totalCents + liabilitiesCurrent.totalCents;
  const totalEquityAndLiabilitiesCents = totalLiabilitiesCents + equityWithResult.totalCents;
  return {
    assets: { nonCurrent: assetsNonCurrent, current: assetsCurrent },
    equity: equityWithResult,
    liabilities: { nonCurrent: liabilitiesNonCurrent, current: liabilitiesCurrent },
    totalAssetsCents,
    totalLiabilitiesCents,
    totalEquityAndLiabilitiesCents,
    balanced: totalAssetsCents === totalEquityAndLiabilitiesCents,
  };
}

export function buildBalanceSheet(model: FinancialReadModel) {
  const assetsCents = sumType(model.lines, 'asset');
  const liabilitiesCents = sumType(model.lines, 'liability');
  const equityBeforeResultCents = sumType(model.lines, 'equity');
  const currentYearResultCents =
    sumType(model.lines, 'income') - sumType(model.lines, 'expense');
  const comparisonAssets = sumType(model.comparisonLines, 'asset');
  const comparisonLiabilities = sumType(model.comparisonLines, 'liability');
  const comparisonEquity = sumType(model.comparisonLines, 'equity');
  const comparisonResult =
    sumType(model.comparisonLines, 'income') -
    sumType(model.comparisonLines, 'expense');
  return {
    assetsCents,
    liabilitiesCents,
    equityBeforeResultCents,
    currentYearResultCents,
    equityAndLiabilitiesCents:
      liabilitiesCents + equityBeforeResultCents + currentYearResultCents,
    balanced:
      assetsCents ===
      liabilitiesCents + equityBeforeResultCents + currentYearResultCents,
    lines: [
      statementLine('A', 'Activo', assetsCents, comparisonAssets),
      statementLine('PN', 'Patrimonio neto', equityBeforeResultCents + currentYearResultCents, comparisonEquity + comparisonResult),
      statementLine('P', 'Pasivo', liabilitiesCents, comparisonLiabilities),
    ],
  };
}
