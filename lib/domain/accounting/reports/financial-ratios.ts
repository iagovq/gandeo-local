import type {
  FinancialRatio,
  FinancialReadModel,
} from './financial-report.types.ts';
import { buildFormalBalanceSheet } from './balance-sheet.ts';
import { sumType } from './statement-utils.ts';

const divide = (numerator: number, denominator: number) =>
  denominator === 0 ? null : numerator / denominator;

export function classifyFinancialRatio(
  id: string,
  value: number | null,
): FinancialRatio['status'] {
  if (value === null || !Number.isFinite(value)) return 'unavailable';
  switch (id) {
    case 'current_ratio':
    case 'quick_ratio':
      return value >= 1 ? 'favorable' : 'attention';
    case 'debt_ratio':
      return value <= 0.7 ? 'favorable' : 'attention';
    case 'financial_autonomy':
      return value >= 0.3 ? 'favorable' : 'attention';
    case 'net_margin':
    case 'roa':
    case 'roe':
      return value > 0 ? 'favorable' : 'attention';
    default:
      return 'unavailable';
  }
}

export function calculateFinancialRatios(model: FinancialReadModel): FinancialRatio[] {
  const assets = sumType(model.lines, 'asset');
  const liabilities = sumType(model.lines, 'liability');
  const equity = sumType(model.lines, 'equity');
  const revenue = sumType(model.lines, 'income');
  const expenses = sumType(model.lines, 'expense');
  const profit = revenue - expenses;
  const formalBalance = buildFormalBalanceSheet(model);
  const currentAssets = formalBalance.assets.current.totalCents;
  const currentLiabilities = formalBalance.liabilities.current.totalCents;
  const inventory = formalBalance.assets.current.lines
    .filter((line) => /^3/.test(line.code))
    .reduce((sum, line) => sum + line.currentCents, 0);
  const make = (
    id: string,
    label: string,
    formula: string,
    numeratorCents: number,
    denominatorCents: number,
    unit: FinancialRatio['unit'] = 'ratio',
  ): FinancialRatio => {
    const value = divide(numeratorCents, denominatorCents);
    return {
      id,
      label,
      formula,
      numeratorCents,
      denominatorCents,
      value,
      unit,
      guidance: 'Orientación interna; no constituye un benchmark sectorial oficial.',
      status: classifyFinancialRatio(id, value),
    };
  };
  return [
    make('current_ratio', 'Liquidez', 'Activo corriente / Pasivo corriente', currentAssets, currentLiabilities),
    make('quick_ratio', 'Prueba ácida', '(Activo corriente - existencias) / Pasivo corriente', currentAssets - inventory, currentLiabilities),
    make('debt_ratio', 'Endeudamiento', 'Pasivo / Activo', liabilities, assets, 'percent'),
    make('financial_autonomy', 'Autonomía financiera', 'Patrimonio neto / Activo', equity + profit, assets, 'percent'),
    make('net_margin', 'Margen neto', 'Resultado / Ingresos', profit, revenue, 'percent'),
    make('roa', 'ROA', 'Resultado / Activo', profit, assets, 'percent'),
    make('roe', 'ROE', 'Resultado / Patrimonio neto', profit, equity + profit, 'percent'),
  ];
}
