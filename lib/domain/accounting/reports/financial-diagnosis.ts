import type {
  FinancialRatio,
  FinancialReportQuality,
} from './financial-report.types.ts';

export function buildFinancialDiagnosis(input: {
  ratios: FinancialRatio[];
  dataQuality: FinancialReportQuality;
}) {
  if (input.dataQuality.level === 'insufficient') {
    return { overall: 'insufficient_data' as const, strengths: [], risks: [], actions: [], dataQuality: input.dataQuality };
  }
  const current = input.ratios.find((ratio) => ratio.id === 'current_ratio');
  const debt = input.ratios.find((ratio) => ratio.id === 'debt_ratio');
  type Finding = {
    id: string;
    metricId: string;
    value: number;
    message: string;
  };
  const risks: Finding[] = [];
  const strengths: Finding[] = [];
  const actions: Finding[] = [];
  if (current?.value !== null && current?.value !== undefined) {
    const finding = { id: 'liquidity', metricId: current.id, value: current.value, message: current.value < 1 ? 'La liquidez requiere seguimiento.' : 'La liquidez cubre el pasivo corriente.' };
    (current.value < 1 ? risks : strengths).push(finding);
    if (current.value < 1) actions.push({ ...finding, id: 'liquidity_action', message: 'Revisar calendario de cobros y pagos.' });
  }
  if (debt?.value !== null && debt?.value !== undefined && debt.value > 0.7) {
    risks.push({ id: 'debt', metricId: debt.id, value: debt.value, message: 'El endeudamiento es elevado según la orientación interna.' });
  }
  return {
    overall: risks.length > 1 ? 'critical' as const : risks.length ? 'watch' as const : 'healthy' as const,
    strengths,
    risks,
    actions,
    dataQuality: input.dataQuality,
  };
}
