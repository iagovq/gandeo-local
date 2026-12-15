import React from 'react';
import { renderToStream } from '@react-pdf/renderer';
import * as XLSX from '@e965/xlsx';

import { FinancialReportDocument } from '@/components/pdf/FinancialReportDocument';
import { buildBalanceSheet, buildFormalBalanceSheet } from './balance-sheet';
import { buildCashFlow } from './cash-flow';
import { buildEquityChanges } from './equity-changes';
import { calculateFinancialRatios } from './financial-ratios';
import type { FinancialReadModel } from './financial-report.types';
import { buildFinancialDiagnosis } from './financial-diagnosis';
import { buildProfitAndLoss } from './profit-and-loss';
import { assessFinancialReportQuality } from './report-quality';
import { buildTrialBalance } from './trial-balance';

export const financialWorkbookSheetNames = [
  'Resumen', 'Balance', 'PyG', 'Patrimonio neto', 'Sumas y saldos', 'Diario', 'Mayor',
  'Tesorería', 'Cobros', 'Pagos', 'IVA', 'Inmovilizado', 'Ratios', 'Diagnóstico',
] as const;

export function buildFinancialReportBundle(model: FinancialReadModel) {
  const quality = assessFinancialReportQuality(model);
  const ratios = calculateFinancialRatios(model);
  return {
    model,
    quality,
    balance: buildBalanceSheet(model),
    formalBalance: buildFormalBalanceSheet(model),
    pnl: buildProfitAndLoss(model),
    equityChanges: buildEquityChanges(model),
    trialBalance: buildTrialBalance(model),
    cashFlow: buildCashFlow(model),
    ratios,
    diagnosis: buildFinancialDiagnosis({
      ratios,
      dataQuality: quality,
    }),
  };
}

export async function generateFinancialReportPdf(bundle: ReturnType<typeof buildFinancialReportBundle>) {
  const money = (cents: number) => `${(cents / 100).toFixed(2)} €`;
  const element = React.createElement(FinancialReportDocument, {
    bundle: {
      entityName: bundle.model.entityName,
      from: bundle.model.from,
      to: bundle.model.to,
      generatedAt: bundle.model.generatedAt,
      summary: [
        { label: 'Activo total', value: money(bundle.formalBalance.totalAssetsCents) },
        { label: 'Ingresos', value: money(bundle.pnl.revenueCents) },
        { label: 'Resultado del ejercicio', value: money(bundle.pnl.profitCents) },
        { label: 'Flujo neto de tesorería', value: money(bundle.cashFlow.netCashFlowCents) },
      ],
      formalBalance: bundle.formalBalance,
      pnl: bundle.pnl,
      equityChanges: bundle.equityChanges,
      cashFlow: bundle.cashFlow,
      trialBalance: bundle.trialBalance,
      ratios: bundle.ratios,
    },
  }) as Parameters<typeof renderToStream>[0];
  const stream = await renderToStream(element);
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  return new Uint8Array(Buffer.concat(chunks));
}

export function generateFinancialWorkbook(bundle: ReturnType<typeof buildFinancialReportBundle>) {
  const workbook = XLSX.utils.book_new();
  const add = (name: string, rows: unknown[][]) =>
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), name);
  add('Resumen', [['Gandeo · Informe financiero'], ['Entidad', bundle.model.entityName], ['Periodo', `${bundle.model.from} — ${bundle.model.to}`], ['Origen', 'Asientos publicados y trazables'], ['Aviso', 'No sustituye la revisión de la asesoría']]);
  add('Balance', [
    ['Estado de situación financiera'],
    ['Sección', 'Código', 'Concepto', 'Actual €', 'Comparación €'],
    ['Activo no corriente', '', '', bundle.formalBalance.assets.nonCurrent.totalCents / 100, ''],
    ...bundle.formalBalance.assets.nonCurrent.lines.map((row) => ['Activo no corriente', row.code, row.label, row.currentCents / 100, row.comparisonCents / 100]),
    ['Activo corriente', '', '', bundle.formalBalance.assets.current.totalCents / 100, ''],
    ...bundle.formalBalance.assets.current.lines.map((row) => ['Activo corriente', row.code, row.label, row.currentCents / 100, row.comparisonCents / 100]),
    ['Total activo', '', '', bundle.formalBalance.totalAssetsCents / 100, ''],
    ['Patrimonio neto', '', '', bundle.formalBalance.equity.totalCents / 100, ''],
    ...bundle.formalBalance.equity.lines.map((row) => ['Patrimonio neto', row.code, row.label, row.currentCents / 100, row.comparisonCents / 100]),
    ['Pasivo no corriente', '', '', bundle.formalBalance.liabilities.nonCurrent.totalCents / 100, ''],
    ...bundle.formalBalance.liabilities.nonCurrent.lines.map((row) => ['Pasivo no corriente', row.code, row.label, row.currentCents / 100, row.comparisonCents / 100]),
    ['Pasivo corriente', '', '', bundle.formalBalance.liabilities.current.totalCents / 100, ''],
    ...bundle.formalBalance.liabilities.current.lines.map((row) => ['Pasivo corriente', row.code, row.label, row.currentCents / 100, row.comparisonCents / 100]),
    ['Total patrimonio neto y pasivo', '', '', bundle.formalBalance.totalEquityAndLiabilitiesCents / 100, ''],
  ]);
  add('PyG', [['Cuenta de pérdidas y ganancias'], ['Código', 'Concepto', 'Actual €', 'Comparación €'], ...bundle.pnl.lines.map((row) => [row.code, row.label, row.currentCents / 100, row.comparisonCents / 100])]);
  const sheetMoney = (cents: number | null) => cents === null ? '' : cents / 100;
  add('Patrimonio neto', [['Estado de cambios en el patrimonio neto'], ['Concepto', 'Importe €'], ['Patrimonio neto inicial', sheetMoney(bundle.equityChanges.openingEquityCents)], ['Aportaciones y movimientos del titular', sheetMoney(bundle.equityChanges.ownerMovementsCents)], ['Resultado del ejercicio', sheetMoney(bundle.equityChanges.resultCents)], ['Patrimonio neto final', sheetMoney(bundle.equityChanges.closingEquityCents)]]);
  add('Sumas y saldos', [['Cuenta', 'Nombre', 'Debe €', 'Haber €', 'Saldo €'], ...bundle.trialBalance.lines.map((row) => [row.code, row.label, row.debitCents / 100, row.creditCents / 100, row.balanceCents / 100])]);
  add('Diario', [['Fecha', 'Asiento', 'Cuenta', 'Debe €', 'Haber €'], ...bundle.model.lines.map((line) => [line.entryDate, line.entryNumber, line.accountCode, line.debitCents / 100, line.creditCents / 100])]);
  add('Mayor', [['Cuenta', 'Nombre', 'Fecha', 'Debe €', 'Haber €'], ...bundle.model.lines.map((line) => [line.accountCode, line.accountName, line.entryDate, line.debitCents / 100, line.creditCents / 100])]);
  add('Tesorería', [['Entradas €', 'Salidas €', 'Flujo neto €'], [bundle.cashFlow.inflowsCents / 100, bundle.cashFlow.outflowsCents / 100, bundle.cashFlow.netCashFlowCents / 100]]);
  add('Cobros', [['Pendiente', 'Vencimiento']]);
  add('Pagos', [['Pendiente', 'Vencimiento']]);
  add('IVA', [['Dirección', 'Base €', 'Cuota €']]);
  add('Inmovilizado', [['Activo', 'Coste €', 'Amortización €']]);
  add('Ratios', [['Indicador', 'Fórmula', 'Valor', 'Estado', 'Orientación'], ...bundle.ratios.map((ratio) => [ratio.label, ratio.formula, ratio.value, ratio.status, ratio.guidance])]);
  add('Diagnóstico', [['Lectura rápida'], ['Fortalezas', ...bundle.diagnosis.strengths.map((finding) => finding.message)], ['Riesgos', ...bundle.diagnosis.risks.map((finding) => finding.message)], ['Acciones', ...bundle.diagnosis.actions.map((finding) => finding.message)]]);
  return new Uint8Array(XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }));
}
