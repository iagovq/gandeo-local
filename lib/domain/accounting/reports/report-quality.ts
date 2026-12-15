import type {
  FinancialReadModel,
  FinancialReportQuality,
} from './financial-report.types.ts';

export function assessFinancialReportQuality(
  model: FinancialReadModel,
): FinancialReportQuality {
  const issues: string[] = [];
  let score = 100;
  if (!model.periodsClosed) {
    issues.push('open_period');
    score -= 12;
  }
  if (model.unreconciledBankMovements) {
    issues.push('unreconciled_bank_movements');
    score -= Math.min(20, model.unreconciledBankMovements * 4);
  }
  if (model.missingSourceDocuments) {
    issues.push('missing_source_documents');
    score -= Math.min(25, model.missingSourceDocuments * 5);
  }
  if (!model.entries.length) {
    issues.push('no_posted_entries');
    score = 0;
  }
  return {
    level: score < 50 ? 'insufficient' : score < 90 ? 'warning' : 'complete',
    score: Math.max(0, score),
    issues,
    generatedFromPostedEntriesOnly: true,
  };
}
