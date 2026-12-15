import type {
  FinancialLine,
  FinancialReadModel,
  FinancialReportQuery,
} from './financial-report.types.ts';

type InputEntry = {
  id: string;
  status: string;
  entryDate: string;
  lines: Omit<FinancialLine, 'entryId' | 'entryDate' | 'status'>[];
};

type FinancialReadModelRow = {
  farm_id: string | null;
  debit_cents: number | string;
  credit_cents: number | string;
  journal_entries: {
    id: string;
    entry_number: number | null;
    entry_date: string;
    status: string;
    journal_entry_sources?: Array<{
      source_type: string;
      source_id: string;
    }> | null;
  } | Array<{
    id: string;
    entry_number: number | null;
    entry_date: string;
    status: string;
    journal_entry_sources?: Array<{
      source_type: string;
      source_id: string;
    }> | null;
  }>;
  accounting_accounts: {
    code: string;
    name: string;
    account_type: FinancialLine['accountType'];
  } | Array<{
    code: string;
    name: string;
    account_type: FinancialLine['accountType'];
  }>;
};

export const financialReadModelSelect =
  'farm_id,debit_cents,credit_cents,journal_entries!inner(id,entry_number,entry_date,status,accounting_entity_id,journal_entry_sources(source_type,source_id)),accounting_accounts!inner(code,name,account_type)';

export function buildFinancialReadModel(
  entries: InputEntry[],
  metadata: Partial<FinancialReadModel> = {},
): FinancialReadModel {
  const posted = entries.filter((entry) => entry.status === 'posted');
  return {
    entityId: metadata.entityId ?? '',
    entityName: metadata.entityName ?? '',
    from: metadata.from ?? '',
    to: metadata.to ?? '',
    farmIds: metadata.farmIds ?? [],
    generatedAt: metadata.generatedAt ?? new Date().toISOString(),
    periodsClosed: metadata.periodsClosed ?? false,
    unreconciledBankMovements: metadata.unreconciledBankMovements ?? 0,
    missingSourceDocuments: metadata.missingSourceDocuments ?? 0,
    entries: posted.map(({ id, entryDate }) => ({
      id,
      status: 'posted',
      entryDate,
    })),
    lines: posted.flatMap((entry) =>
      entry.lines.map((line) => ({
        ...line,
        entryId: entry.id,
        entryDate: entry.entryDate,
        status: 'posted',
      })),
    ),
    comparisonLines: metadata.comparisonLines ?? [],
  };
}

export function mapFinancialReadModelRows(
  rows: FinancialReadModelRow[],
): InputEntry[] {
  const byEntry = new Map<string, InputEntry>();
  for (const row of rows) {
    const entry = Array.isArray(row.journal_entries)
      ? row.journal_entries[0]
      : row.journal_entries;
    const account = Array.isArray(row.accounting_accounts)
      ? row.accounting_accounts[0]
      : row.accounting_accounts;
    if (!entry || !account) continue;
    const documentSource = entry.journal_entry_sources?.find(
      (source) => source.source_type === 'document',
    );
    const current: InputEntry = byEntry.get(entry.id) ?? {
      id: entry.id,
      status: entry.status,
      entryDate: entry.entry_date,
      lines: [],
    };
    current.lines.push({
      entryNumber: entry.entry_number,
      accountCode: account.code,
      accountName: account.name,
      accountType: account.account_type,
      debitCents: Number(row.debit_cents),
      creditCents: Number(row.credit_cents),
      farmId: row.farm_id,
      documentId: documentSource?.source_id ?? null,
    });
    byEntry.set(entry.id, current);
  }
  return [...byEntry.values()];
}

export async function getFinancialReadModel(
  query: FinancialReportQuery,
): Promise<FinancialReadModel> {
  const { createClient } = await import('../../../supabase/server');
  const supabase = await createClient();
  const request = supabase
    .from('journal_lines')
    .select(financialReadModelSelect)
    .eq('accounting_entity_id', query.accountingEntityId)
    .eq('journal_entries.status', 'posted')
    .gte('journal_entries.entry_date', query.from)
    .lte('journal_entries.entry_date', query.to);
  if (query.farmIds?.length) request.in('farm_id', query.farmIds);
  const { data, error } = await request;
  if (error) throw new Error(error.message);

  return buildFinancialReadModel(
    mapFinancialReadModelRows((data ?? []) as unknown as FinancialReadModelRow[]), {
    entityId: query.accountingEntityId,
    from: query.from,
    to: query.to,
    farmIds: query.farmIds ?? [],
    },
  );
}
