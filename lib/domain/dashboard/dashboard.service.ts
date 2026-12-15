import { cache } from 'react';
import { createClient } from '@/lib/supabase/server';
import { selectAllPages } from '@/lib/supabase/select-all-pages';
import type { Locale } from '@/lib/i18n/config';
import { localizePath } from '@/lib/i18n/navigation';
import { formatMoney } from '@/lib/formatters/money';
import {
  buildAnimalBreedDistribution,
  buildAnimalSexDistribution,
} from '@/lib/domain/dashboard/animal-distribution';
import {
  getCurrentEconomyPeriod,
  getEconomyPeriodBounds,
} from '@/lib/domain/economy/economy-period';
import { getCuadernoEntriesForFarm } from '@/lib/domain/cuaderno/cuaderno.service';
import type { CuadernoEntrySource } from '@/lib/domain/cuaderno/cuaderno-entries';

export type DashboardKPIs = {
  totalAnimals: number;
  activeAnimals: number;
  soldAnimals: number;
  deadAnimals: number;
  totalLots: number;
  activeLots: number;
  totalDocuments: number;
  pendingDocuments: number;
  confirmedDocuments: number;
  monthlyIncome: number;
  monthlyExpenses: number;
  monthlyBalance: number;
  yearlyIncome: number;
  yearlyExpenses: number;
  yearlyBalance: number;
  totalFeedProducts: number;
  recentFeedMovements: number;
  contactsCount: number;
  transactionsCount: number;
};

export type MonthlyData = {
  month: string;
  income: number;
  expenses: number;
  balance: number;
};

export type AnimalDistribution = {
  label: string;
  value: number;
  color: string;
};

export type AnimalDistributionBreakdown = {
  sex: AnimalDistribution[];
  breed: AnimalDistribution[];
};

export type DocumentByType = {
  type: string;
  label: string;
  count: number;
  color: string;
};

export type TransactionByCategory = {
  category: string;
  label: string;
  amount: number;
  color: string;
};

export type RecentActivity = {
  id: string;
  type: CuadernoEntrySource;
  title: string;
  description: string;
  date: string;
  icon: string;
  entityId: string;
  href?: string;
};

export type AlertItem = {
  id: string;
  type: 'warning' | 'info' | 'success';
  title: string;
  description: string;
  action?: string;
  actionHref?: string;
};

const monthLabels: Record<Locale, string[]> = {
  es: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'],
  gl: ['xan', 'feb', 'mar', 'abr', 'mai', 'xuñ', 'xul', 'ago', 'set', 'out', 'nov', 'dec'],
};

const docTypeLabels: Record<Locale, Record<string, string>> = {
  es: {
    invoice_purchase: 'Facturas compra',
    invoice_sale: 'Facturas venta',
    delivery_note: 'Albaranes',
    health_document: 'Sanitarios',
    prescription: 'Recetas',
    guide: 'Guías',
    dib: 'DIB',
    generated_invoice: 'Facturas generadas',
    generated_monthly_report: 'Informes mensuales',
    other: 'Otros',
    unknown: 'Desconocidos',
  },
  gl: {
    invoice_purchase: 'Facturas compra',
    invoice_sale: 'Facturas venda',
    delivery_note: 'Albarás',
    health_document: 'Sanitarios',
    prescription: 'Receitas',
    guide: 'Guías',
    dib: 'DIB',
    generated_invoice: 'Facturas xeradas',
    generated_monthly_report: 'Informes mensuais',
    other: 'Outros',
    unknown: 'Descoñecidos',
  },
};

const docTypeColors: Record<string, string> = {
  invoice_purchase: '#ef4444',
  invoice_sale: '#22c55e',
  delivery_note: '#3b82f6',
  health_document: '#f59e0b',
  prescription: '#8b5cf6',
  guide: '#06b6d4',
  dib: '#ec4899',
  generated_invoice: '#10b981',
  generated_monthly_report: '#eab308',
  other: '#6b7280',
  unknown: '#9ca3af',
};

const categoryLabels: Record<Locale, Record<string, string>> = {
  es: {
    feed: 'Pienso',
    veterinary: 'Veterinario',
    medicine: 'Medicinas',
    transport: 'Transporte',
    animals: 'Animales',
    machinery: 'Maquinaria',
    fuel: 'Combustible',
    insurance: 'Seguros',
    administration: 'Administración',
    sales: 'Ventas',
    other: 'Otros',
  },
  gl: {
    feed: 'Penso',
    veterinary: 'Veterinario',
    medicine: 'Medicinas',
    transport: 'Transporte',
    animals: 'Animais',
    machinery: 'Maquinaria',
    fuel: 'Combustible',
    insurance: 'Seguros',
    administration: 'Administración',
    sales: 'Vendas',
    other: 'Outros',
  },
};

const categoryColors: Record<string, string> = {
  feed: '#f59e0b',
  veterinary: '#ef4444',
  medicine: '#ec4899',
  transport: '#3b82f6',
  animals: '#22c55e',
  machinery: '#6b7280',
  fuel: '#f97316',
  insurance: '#8b5cf6',
  administration: '#06b6d4',
  sales: '#10b981',
  other: '#9ca3af',
};

type DashboardReadClient = Awaited<ReturnType<typeof createClient>>;

type DashboardAnimalRow = { status: string; sex: string; breed: string | null };
type DashboardDocumentRow = {
  id: string;
  status: string;
  document_type: string;
  total_amount: string | number | null;
};
type DashboardConfirmedTxRow = {
  type: string;
  category: string;
  total_amount: string | number;
  date: string;
};

async function fetchDashboardAnimals(supabase: DashboardReadClient, farmId: string): Promise<DashboardAnimalRow[]> {
  return selectAllPages<DashboardAnimalRow>((from, to) =>
    supabase
      .from('animals')
      .select('status,sex,breed')
      .eq('farm_id', farmId)
      .is('deleted_at', null)
      .order('id', { ascending: true })
      .range(from, to),
  );
}

const getDashboardAnimalsCached = cache(async (farmId: string) => {
  const supabase = await createClient();
  return fetchDashboardAnimals(supabase, farmId);
});

async function fetchDashboardDocuments(supabase: DashboardReadClient, farmId: string): Promise<DashboardDocumentRow[]> {
  return selectAllPages<DashboardDocumentRow>((from, to) =>
    supabase
      .from('documents')
      .select('id,status,document_type,total_amount')
      .eq('farm_id', farmId)
      .is('deleted_at', null)
      .order('id', { ascending: true })
      .range(from, to),
  );
}

const getDashboardDocumentsCached = cache(async (farmId: string) => {
  const supabase = await createClient();
  return fetchDashboardDocuments(supabase, farmId);
});

function getSharedDashboardTransactionStartDate(now = new Date()) {
  const firstDayOfYear = new Date(now.getFullYear(), 0, 1).toISOString().split('T')[0];
  const recentSince = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
  return firstDayOfYear < recentSince ? firstDayOfYear : recentSince;
}

async function fetchDashboardConfirmedTransactions(
  supabase: DashboardReadClient,
  farmId: string,
  sinceDate: string,
): Promise<DashboardConfirmedTxRow[]> {
  return selectAllPages<DashboardConfirmedTxRow>((from, to) =>
    supabase
      .from('transactions')
      .select('type,category,total_amount,date')
      .eq('farm_id', farmId)
      .eq('status', 'confirmed')
      .gte('date', sinceDate)
      .order('id', { ascending: true })
      .range(from, to),
  );
}

const getDashboardConfirmedTransactionsCached = cache(async (farmId: string, sinceDate: string) => {
  const supabase = await createClient();
  return fetchDashboardConfirmedTransactions(supabase, farmId, sinceDate);
});

export async function getDashboardKPIs(farmId: string, client?: DashboardReadClient): Promise<DashboardKPIs> {
  const supabase = client ?? await createClient();
  const now = new Date();
  const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
  const firstDayOfYear = new Date(now.getFullYear(), 0, 1).toISOString().split('T')[0];
  const sharedTxSince = getSharedDashboardTransactionStartDate(now);
  const recentFeedSince = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const [
    animals,
    lotsResult,
    docs,
    confirmedTransactions,
    feedProductsResult,
    feedMovementsResult,
    contactsResult,
    transactionCountResult,
  ] = await Promise.all([
    client
      ? supabase.from('animals').select('status').eq('farm_id', farmId).is('deleted_at', null).then((res) => {
          if (res.error) throw new Error(res.error.message);
          return (res.data ?? []) as Array<{ status: string }>;
        })
      : getDashboardAnimalsCached(farmId),
    supabase.from('lots').select('status').eq('farm_id', farmId),
    client
      ? supabase.from('documents').select('status').eq('farm_id', farmId).is('deleted_at', null).then((res) => {
          if (res.error) throw new Error(res.error.message);
          return (res.data ?? []) as Array<{ status: string }>;
        })
      : getDashboardDocumentsCached(farmId),
    client
      ? supabase
          .from('transactions')
          .select('type,total_amount,date')
          .eq('farm_id', farmId)
          .eq('status', 'confirmed')
          .gte('date', firstDayOfYear)
          .then((res) => {
            if (res.error) throw new Error(res.error.message);
            return (res.data ?? []) as Array<{ type: string; total_amount: string | number; date: string }>;
          })
      : getDashboardConfirmedTransactionsCached(farmId, sharedTxSince),
    supabase.from('feed_products').select('*', { count: 'exact', head: true }).eq('farm_id', farmId),
    supabase
      .from('feed_stock_movements')
      .select('*', { count: 'exact', head: true })
      .eq('farm_id', farmId)
      .gte('created_at', recentFeedSince),
    supabase.from('contacts').select('*', { count: 'exact', head: true }).eq('farm_id', farmId),
    supabase.from('transactions').select('*', { count: 'exact', head: true }).eq('farm_id', farmId),
  ]);

  for (const result of [lotsResult, feedProductsResult, feedMovementsResult, contactsResult, transactionCountResult]) {
    if (result.error) throw new Error(result.error.message);
  }

  const activeAnimals = animals.filter((a) => a.status === 'active').length;
  const soldAnimals = animals.filter((a) => a.status === 'sold').length;
  const deadAnimals = animals.filter((a) => a.status === 'dead').length;
  const lots = lotsResult.data ?? [];
  const activeLots = lots.filter((l) => l.status === 'active').length;
  const pendingDocs = docs.filter((d) => ['received', 'pending_review'].includes(d.status)).length;
  const confirmedDocs = docs.filter((d) => d.status === 'confirmed').length;
  const yearTransactions = confirmedTransactions.filter((t) => t.date >= firstDayOfYear);
  const yearlyIncome = yearTransactions
    .filter((t) => t.type === 'income')
    .reduce((sum, t) => sum + Number(t.total_amount), 0);
  const yearlyExpenses = yearTransactions
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + Number(t.total_amount), 0);

  const transactions = yearTransactions.filter((t) => t.date >= firstDayOfMonth);
  const monthlyIncome = transactions
    .filter((t) => t.type === 'income')
    .reduce((sum, t) => sum + Number(t.total_amount), 0);
  const monthlyExpenses = transactions
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + Number(t.total_amount), 0);

  return {
    totalAnimals: animals.length,
    activeAnimals,
    soldAnimals,
    deadAnimals,
    totalLots: lots.length,
    activeLots,
    totalDocuments: docs.length,
    pendingDocuments: pendingDocs,
    confirmedDocuments: confirmedDocs,
    monthlyIncome,
    monthlyExpenses,
    monthlyBalance: monthlyIncome - monthlyExpenses,
    yearlyIncome,
    yearlyExpenses,
    yearlyBalance: yearlyIncome - yearlyExpenses,
    totalFeedProducts: feedProductsResult.count ?? 0,
    recentFeedMovements: feedMovementsResult.count ?? 0,
    contactsCount: contactsResult.count ?? 0,
    transactionsCount: transactionCountResult.count ?? 0,
  };
}

export async function getMonthlyEconomicData(farmId: string, locale: Locale = 'es'): Promise<MonthlyData[]> {
  const supabase = await createClient();
  const now = new Date();
  const currentPeriod = getCurrentEconomyPeriod(now);
  const monthDefinitions = Array.from({ length: 6 }, (_, index) => {
    const monthsBeforeCurrent = 5 - index;
    const serialMonth = currentPeriod.year * 12 + currentPeriod.month - 1 - monthsBeforeCurrent;
    const year = Math.floor(serialMonth / 12);
    const month = (serialMonth % 12) + 1;
    const bounds = getEconomyPeriodBounds({ year, month });
    return {
      key: bounds.start.slice(0, 7),
      start: bounds.start,
      end: bounds.closingDate,
      label: `${monthLabels[locale][month - 1]} ${String(year).slice(-2)}`,
    };
  });
  const rangeStart = monthDefinitions[0].start;
  const rangeEnd = monthDefinitions.at(-1)?.end ?? monthDefinitions[0].end;
  const data = await selectAllPages<{ type: string; total_amount: string | number; date: string | null }>((from, to) =>
    supabase
      .from('transactions')
      .select('type,total_amount,date')
      .eq('farm_id', farmId)
      .eq('status', 'confirmed')
      .gte('date', rangeStart)
      .lte('date', rangeEnd)
      .order('id', { ascending: true })
      .range(from, to),
  );
  const totals = new Map<string, { income: number; expenses: number }>();

  for (const transaction of data) {
    const key = transaction.date?.slice(0, 7);
    if (!key) continue;
    const current = totals.get(key) ?? { income: 0, expenses: 0 };
    if (transaction.type === 'income') {
      current.income += Number(transaction.total_amount);
    } else if (transaction.type === 'expense') {
      current.expenses += Number(transaction.total_amount);
    }
    totals.set(key, current);
  }

  return monthDefinitions.map((definition) => {
    const total = totals.get(definition.key) ?? { income: 0, expenses: 0 };
    return {
      month: definition.label,
      income: total.income,
      expenses: total.expenses,
      balance: total.income - total.expenses,
    };
  });
}

export async function getAnimalDistribution(farmId: string, locale: Locale = 'es', client?: DashboardReadClient): Promise<AnimalDistribution[]> {
  const animals = client
    ? await client
        .from('animals')
        .select('sex')
        .eq('farm_id', farmId)
        .is('deleted_at', null)
        .then((res) => {
          if (res.error) throw new Error(res.error.message);
          return res.data ?? [];
        })
    : await getDashboardAnimalsCached(farmId);

  return buildAnimalSexDistribution(animals, locale);
}

export async function getAnimalDistributionBreakdown(
  farmId: string,
  locale: Locale = 'es',
): Promise<AnimalDistributionBreakdown> {
  const animals = await getDashboardAnimalsCached(farmId);

  return {
    sex: buildAnimalSexDistribution(animals, locale),
    breed: buildAnimalBreedDistribution(animals, locale),
  };
}

export async function getDocumentsByType(farmId: string, locale: Locale = 'es'): Promise<DocumentByType[]> {
  const docs = await getDashboardDocumentsCached(farmId);
  const counts: Record<string, number> = {};

  for (const doc of docs) {
    counts[doc.document_type] = (counts[doc.document_type] ?? 0) + 1;
  }

  return Object.entries(counts).map(([type, count]) => ({
    type,
    label: docTypeLabels[locale][type] ?? type,
    count,
    color: docTypeColors[type] ?? '#6b7280',
  }));
}

export async function getTransactionsByCategory(farmId: string, locale: Locale = 'es'): Promise<TransactionByCategory[]> {
  const now = new Date();
  const firstDayOfYear = new Date(now.getFullYear(), 0, 1).toISOString().split('T')[0];
  const sharedTxSince = getSharedDashboardTransactionStartDate(now);
  const confirmedTxs = await getDashboardConfirmedTransactionsCached(farmId, sharedTxSince);
  const txs = confirmedTxs.filter((tx) => tx.type === 'expense' && tx.date >= firstDayOfYear);
  const amounts: Record<string, number> = {};

  for (const tx of txs) {
    amounts[tx.category] = (amounts[tx.category] ?? 0) + Number(tx.total_amount);
  }

  return Object.entries(amounts)
    .map(([category, amount]) => ({
      category,
      label: categoryLabels[locale][category] ?? category,
      amount,
      color: categoryColors[category] ?? '#6b7280',
    }))
    .sort((a, b) => b.amount - a.amount);
}

export async function getRecentActivity(farmId: string, locale: Locale = 'es'): Promise<RecentActivity[]> {
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const cuadernoEntries = await getCuadernoEntriesForFarm(farmId, locale, { since, limit: 10 });

  return cuadernoEntries.map((entry) => ({
    id: `${entry.source}-${entry.id}`,
    type: entry.source,
    title: entry.title,
    description: entry.description,
    date: entry.occurredAt,
    icon: entry.icon,
    entityId: entry.entityId ?? entry.id,
    href: entry.href ?? undefined,
  }));
}

const dashboardAlertCopy = {
  es: {
    pendingDocuments: (count: number) => ({
      title: 'Documentos pendientes',
      description: count === 1
        ? 'Tienes 1 documento pendiente de revisión o confirmación.'
        : `Tienes ${count} documentos pendientes de revisión o confirmación.`,
      action: 'Ver documentos',
    }),
    pendingTransactions: (count: number) => ({
      title: 'Movimientos por registrar',
      description: count === 1
        ? '1 factura confirmada sin movimiento económico asociado.'
        : `${count} facturas confirmadas sin movimiento económico asociado.`,
      action: 'Registrar',
    }),
    lowFeed: (stock: number) => ({
      title: 'Stock de pienso bajo',
      description: `El stock total de pienso es de ${stock.toLocaleString('es-ES', { maximumFractionDigits: 1 })} kg. Considera reponer.`,
      action: 'Gestionar pienso',
    }),
    positiveBalance: (income: number, expenses: number) => ({
      title: 'Buen mes',
      description: `Este mes los ingresos (${formatMoney(income, { locale: 'es' })}) superan los gastos (${formatMoney(expenses, { locale: 'es' })}).`,
    }),
  },
  gl: {
    pendingDocuments: (count: number) => ({
      title: 'Documentos pendentes',
      description: count === 1
        ? 'Tes 1 documento pendente de revisión ou confirmación.'
        : `Tes ${count} documentos pendentes de revisión ou confirmación.`,
      action: 'Ver documentos',
    }),
    pendingTransactions: (count: number) => ({
      title: 'Movementos por rexistrar',
      description: count === 1
        ? '1 factura confirmada sen movemento económico asociado.'
        : `${count} facturas confirmadas sen movemento económico asociado.`,
      action: 'Rexistrar',
    }),
    lowFeed: (stock: number) => ({
      title: 'Stock de penso baixo',
      description: `O stock total de penso é de ${stock.toLocaleString('gl-ES', { maximumFractionDigits: 1 })} kg. Valora repoñelo.`,
      action: 'Xestionar penso',
    }),
    positiveBalance: (income: number, expenses: number) => ({
      title: 'Bo mes',
      description: `Este mes os ingresos (${formatMoney(income, { locale: 'gl' })}) superan os gastos (${formatMoney(expenses, { locale: 'gl' })}).`,
    }),
  },
} satisfies Record<Locale, Record<string, (...args: never[]) => { title: string; description: string; action?: string }>>;

function farmDashboardHref(locale: Locale, farmId: string, path: '/dashboard/economy' | '/dashboard/tools', hash?: string) {
  return `${localizePath(locale, path)}?farm=${encodeURIComponent(farmId)}${hash ?? ''}`;
}

export async function getDashboardAlerts(farmId: string, locale: Locale = 'es', client?: DashboardReadClient): Promise<AlertItem[]> {
  const supabase = client ?? await createClient();
  const alerts: AlertItem[] = [];
  const copy = dashboardAlertCopy[locale];
  const now = new Date();
  const recentSince = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
  const sharedTxSince = getSharedDashboardTransactionStartDate(now);

  let pendingCount = 0;
  let pendingTxDocIds: string[] = [];
  let feedStock: Array<{ type: string; quantity_kg: string | number }> = [];
  let recentTxs: Array<{ type: string; total_amount: string | number }> = [];

  if (client) {
    const [pendingResult, pendingTransactionsResult, feedResult, recentTransactionsResult] = await Promise.all([
      supabase
        .from('documents')
        .select('*', { count: 'exact', head: true })
        .eq('farm_id', farmId).is('deleted_at', null)
        .in('status', ['received', 'pending_review']),
      supabase
        .from('documents')
        .select('id')
        .eq('farm_id', farmId).is('deleted_at', null)
        .eq('status', 'confirmed')
        .in('document_type', ['invoice_purchase', 'invoice_sale'])
        .gt('total_amount', 0),
      supabase
        .from('feed_stock_movements')
        .select('type,quantity_kg')
        .eq('farm_id', farmId),
      supabase
        .from('transactions')
        .select('type,total_amount')
        .eq('farm_id', farmId)
        .eq('status', 'confirmed')
        .gte('date', recentSince),
    ]);
    for (const result of [pendingResult, pendingTransactionsResult, feedResult, recentTransactionsResult]) {
      if (result.error) throw new Error(result.error.message);
    }
    pendingCount = pendingResult.count ?? 0;
    pendingTxDocIds = (pendingTransactionsResult.data ?? []).map((d) => d.id);
    feedStock = feedResult.data ?? [];
    recentTxs = recentTransactionsResult.data ?? [];
  } else {
    const [docs, feedRows, confirmedTxs] = await Promise.all([
      getDashboardDocumentsCached(farmId),
      selectAllPages<{ type: string; quantity_kg: string | number }>((from, to) =>
        supabase
          .from('feed_stock_movements')
          .select('type,quantity_kg')
          .eq('farm_id', farmId)
          .order('id', { ascending: true })
          .range(from, to),
      ),
      getDashboardConfirmedTransactionsCached(farmId, sharedTxSince),
    ]);
    pendingCount = docs.filter((d) => ['received', 'pending_review'].includes(d.status)).length;
    pendingTxDocIds = docs
      .filter(
        (d) =>
          d.status === 'confirmed' &&
          ['invoice_purchase', 'invoice_sale'].includes(d.document_type) &&
          Number(d.total_amount) > 0,
      )
      .map((d) => d.id);
    feedStock = feedRows;
    recentTxs = confirmedTxs.filter((t) => t.date >= recentSince);
  }

  if (pendingCount > 0) {
    const alertCopy = copy.pendingDocuments(pendingCount);
    alerts.push({
      id: 'pending-docs',
      type: 'warning',
      ...alertCopy,
      actionHref: farmDashboardHref(locale, farmId, '/dashboard/tools', '#documents'),
    });
  }

  if (pendingTxDocIds.length > 0) {
    const linkedDocIds = new Set<string>();
    if (client) {
      const { data: linkedTxs, error: linkedTxsError } = await supabase
        .from('transactions')
        .select('document_id')
        .eq('farm_id', farmId)
        .in('document_id', pendingTxDocIds);
      if (linkedTxsError) throw new Error(linkedTxsError.message);
      for (const tx of linkedTxs ?? []) {
        if (tx.document_id) linkedDocIds.add(tx.document_id);
      }
    } else {
      const linkedTxs = await selectAllPages<{ document_id: string | null }>((from, to) =>
        supabase
          .from('transactions')
          .select('document_id')
          .eq('farm_id', farmId)
          .not('document_id', 'is', null)
          .order('id', { ascending: true })
          .range(from, to),
      );
      for (const tx of linkedTxs) {
        if (tx.document_id) linkedDocIds.add(tx.document_id);
      }
    }

    const unlinkedCount = pendingTxDocIds.filter((id) => !linkedDocIds.has(id)).length;

    if (unlinkedCount > 0) {
      const alertCopy = copy.pendingTransactions(unlinkedCount);
      alerts.push({
        id: 'pending-tx',
        type: 'info',
        ...alertCopy,
        actionHref: farmDashboardHref(locale, farmId, '/dashboard/economy'),
      });
    }
  }

  if (feedStock.length > 0) {
    const totalIn = feedStock.filter((m) => m.type === 'in').reduce((s, m) => s + Number(m.quantity_kg), 0);
    const totalOut = feedStock.filter((m) => m.type === 'out').reduce((s, m) => s + Number(m.quantity_kg), 0);
    const stock = totalIn - totalOut;

    if (stock < 100 && stock > 0) {
      const alertCopy = copy.lowFeed(stock);
      alerts.push({
        id: 'low-feed',
        type: 'warning',
        ...alertCopy,
        actionHref: farmDashboardHref(locale, farmId, '/dashboard/tools'),
      });
    }
  }

  if (recentTxs.length > 0) {
    const income = recentTxs.filter((t) => t.type === 'income').reduce((s, t) => s + Number(t.total_amount), 0);
    const expenses = recentTxs.filter((t) => t.type === 'expense').reduce((s, t) => s + Number(t.total_amount), 0);
    if (income > expenses && income > 0) {
      const alertCopy = copy.positiveBalance(income, expenses);
      alerts.push({
        id: 'positive-balance',
        type: 'success',
        ...alertCopy,
      });
    }
  }

  return alerts;
}
