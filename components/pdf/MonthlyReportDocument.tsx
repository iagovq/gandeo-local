import { Document, Page, Text, View, StyleSheet } from '@react-pdf/renderer';
import type { Locale } from '@/lib/i18n/config';
import { getIntlLocale } from '@/lib/i18n/intl';
import type { Messages } from '@/lib/i18n/request';
import type { TransactionCategory } from '@/lib/domain/transactions/transaction.types';

const styles = StyleSheet.create({
  page: {
    paddingTop: 32,
    paddingHorizontal: 40,
    paddingBottom: 72,
    fontFamily: 'Helvetica',
    backgroundColor: '#ffffff',
    color: '#0f172a',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
    borderBottom: '1pt solid #e2e8f0',
    paddingBottom: 12,
  },
  logoContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  logoText: {
    fontSize: 24,
    fontWeight: 800,
    color: '#0d9488',
  },
  headerInfo: {
    alignItems: 'flex-end',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 600,
    color: '#0f172a',
    marginBottom: 4,
  },
  headerSubtitle: {
    fontSize: 10,
    color: '#64748b',
  },
  summaryGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 30,
    gap: 12,
  },
  summaryCard: {
    flex: 1,
    padding: 16,
    borderRadius: 12,
    border: '1pt solid #e2e8f0',
  },
  summaryCardIncome: {
    backgroundColor: '#f0fdf4',
    borderColor: '#bbf7d0',
  },
  summaryCardExpense: {
    backgroundColor: '#fef2f2',
    borderColor: '#fecaca',
  },
  summaryCardBalance: {
    backgroundColor: '#f0fdfa',
    borderColor: '#99f6e4',
  },
  cardLabel: {
    fontSize: 10,
    fontWeight: 600,
    textTransform: 'uppercase',
    color: '#64748b',
    marginBottom: 8,
  },
  cardValue: {
    fontSize: 20,
    fontWeight: 800,
    color: '#0f172a',
  },
  valueSuccess: { color: '#16a34a' },
  valueDanger: { color: '#dc2626' },
  valuePrimary: { color: '#0d9488' },
  section: {
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: 600,
    marginBottom: 12,
    color: '#0f172a',
  },
  table: {
    width: '100%',
    marginBottom: 20,
  },
  tableHeader: {
    flexDirection: 'row',
    borderBottom: '1pt solid #cbd5e1',
    paddingBottom: 6,
    marginBottom: 6,
  },
  tableHeaderCell: {
    fontSize: 9,
    fontWeight: 600,
    color: '#64748b',
    textTransform: 'uppercase',
  },
  tableRow: {
    flexDirection: 'row',
    borderBottom: '1pt solid #f1f5f9',
    paddingVertical: 8,
  },
  tableCell: {
    fontSize: 10,
    color: '#334155',
  },
  colDate: { width: '12%' },
  colDesc: { width: '32%' },
  colCategory: { width: '20%' },
  colBase: { width: '12%', textAlign: 'right' },
  colTax: { width: '12%', textAlign: 'right' },
  colAmount: { width: '12%', textAlign: 'right' },
  amountIncome: {
    color: '#16a34a',
    fontWeight: 600,
  },
  amountExpense: {
    color: '#dc2626',
    fontWeight: 600,
  },
  footer: {
    position: 'absolute',
    bottom: 40,
    left: 40,
    right: 40,
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTop: '1pt solid #e2e8f0',
    paddingTop: 16,
  },
  footerText: {
    fontSize: 9,
    color: '#94a3b8',
  },
  footerDate: {
    width: '72%',
  },
  footerPage: {
    width: '28%',
    textAlign: 'right',
  },
  signatureBox: {
    marginTop: 40,
    width: 260,
    borderTop: '1pt solid #94a3b8',
    paddingTop: 8,
  },
  signatureText: {
    fontSize: 10,
    color: '#64748b',
    textAlign: 'center',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 20,
    marginBottom: 20,
    padding: 16,
    backgroundColor: '#f8fafc',
    borderRadius: 8,
  },
  statItem: {
    flex: 1,
  },
  statLabel: {
    fontSize: 9,
    color: '#64748b',
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  statValue: {
    fontSize: 14,
    fontWeight: 600,
    color: '#0f172a',
  },
});

function formatMoney(amount: string | number, locale: Locale, currency = 'EUR') {
  const formatter = new Intl.NumberFormat(getIntlLocale(locale), {
    style: 'currency',
    currency,
  });
  return formatter.format(Number(amount));
}

function formatDate(dateStr: string, locale: Locale) {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  return new Intl.DateTimeFormat(getIntlLocale(locale)).format(date);
}

export type PdfMonthlyClosingData = {
  farmId: string;
  farmName: string;
  periodLabel: string;
  income: number;
  expenses: number;
  balance: number;
  documentsCount: number;
  confirmedTransactionsCount: number;
  treatmentsCount?: number;
  confirmedTransactions: Array<{
    id: string;
    type: 'income' | 'expense';
    category: TransactionCategory;
    date: string | null;
    createdAt: string;
    description: string;
    contactName: string | null;
    baseAmount?: string | null;
    taxAmount?: string | null;
    taxPercentage?: number | null;
    totalAmount: string;
    currency: string;
  }>;
};

type MonthlyReportPdfLabels = Messages['dashboard']['closing']['pdf'];

function paginateTransactions(transactions: PdfMonthlyClosingData['confirmedTransactions']) {
  if (transactions.length === 0) return [[]];

  const pages = [transactions.slice(0, 5)];
  for (let index = 5; index < transactions.length; index += 8) {
    pages.push(transactions.slice(index, index + 8));
  }
  return pages;
}

export function MonthlyReportDocument({
  data,
  locale,
  labels,
}: {
  data: PdfMonthlyClosingData;
  locale: Locale;
  labels: MonthlyReportPdfLabels;
}) {
  const generatedDate = new Intl.DateTimeFormat(getIntlLocale(locale), {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(new Date());

  const transactionPages = paginateTransactions(data.confirmedTransactions);

  return (
    <Document>
      {transactionPages.map((transactions, pageIndex) => {
        const isFirstPage = pageIndex === 0;
        const isLastPage = pageIndex === transactionPages.length - 1;

        return (
          <Page size="A4" style={styles.page} key={`transactions-page-${pageIndex}`}>
            <View style={styles.header}>
              <View style={styles.logoContainer}>
                <Text style={styles.logoText}>Gandeo</Text>
              </View>
              <View style={styles.headerInfo}>
                <Text style={styles.headerTitle}>{labels.monthlyTitle}</Text>
                <Text style={styles.headerSubtitle}>{data.periodLabel}</Text>
                <Text style={styles.headerSubtitle}>{data.farmName}</Text>
              </View>
            </View>

            {isFirstPage && (
              <>
                <View style={styles.summaryGrid}>
                  <View style={[styles.summaryCard, styles.summaryCardIncome]}>
                    <Text style={styles.cardLabel}>{labels.income}</Text>
                    <Text style={[styles.cardValue, styles.valueSuccess]}>{formatMoney(data.income, locale)}</Text>
                  </View>
                  <View style={[styles.summaryCard, styles.summaryCardExpense]}>
                    <Text style={styles.cardLabel}>{labels.expenses}</Text>
                    <Text style={[styles.cardValue, styles.valueDanger]}>{formatMoney(data.expenses, locale)}</Text>
                  </View>
                  <View style={[styles.summaryCard, styles.summaryCardBalance]}>
                    <Text style={styles.cardLabel}>{labels.balance}</Text>
                    <Text style={[styles.cardValue, styles.valuePrimary]}>{formatMoney(data.balance, locale)}</Text>
                  </View>
                </View>

                <View style={styles.statsRow}>
                  <View style={styles.statItem}>
                    <Text style={styles.statLabel}>{labels.transactions}</Text>
                    <Text style={styles.statValue}>{data.confirmedTransactionsCount}</Text>
                  </View>
                  <View style={styles.statItem}>
                    <Text style={styles.statLabel}>{labels.documents}</Text>
                    <Text style={styles.statValue}>{data.documentsCount}</Text>
                  </View>
                  {data.treatmentsCount !== undefined && (
                    <View style={styles.statItem}>
                      <Text style={styles.statLabel}>{labels.treatments}</Text>
                      <Text style={styles.statValue}>{data.treatmentsCount}</Text>
                    </View>
                  )}
                </View>
              </>
            )}

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>{labels.confirmedTransactions}</Text>
              <View style={styles.table}>
                <View style={styles.tableHeader}>
                  <Text style={[styles.tableHeaderCell, styles.colDate]}>{labels.date}</Text>
                  <Text style={[styles.tableHeaderCell, styles.colDesc]}>{labels.description}</Text>
                  <Text style={[styles.tableHeaderCell, styles.colCategory]}>{labels.category}</Text>
                  <Text style={[styles.tableHeaderCell, styles.colBase]}>{labels.taxBase}</Text>
                  <Text style={[styles.tableHeaderCell, styles.colTax]}>{labels.vat}</Text>
                  <Text style={[styles.tableHeaderCell, styles.colAmount]}>{labels.total}</Text>
                </View>

                {data.confirmedTransactions.length === 0 && (
                  <View style={styles.tableRow} wrap={false}>
                    <Text style={styles.tableCell}>{labels.noTransactions}</Text>
                  </View>
                )}

                {transactions.map((tx) => (
                  <View style={styles.tableRow} key={tx.id} wrap={false}>
                    <Text style={[styles.tableCell, styles.colDate]}>{formatDate(tx.date ?? tx.createdAt, locale)}</Text>
                    <Text style={[styles.tableCell, styles.colDesc]}>
                      {tx.description}{tx.contactName ? ` - ${tx.contactName}` : ''}
                    </Text>
                    <Text style={[styles.tableCell, styles.colCategory]}>{labels.categories[tx.category] ?? tx.category}</Text>
                    <Text style={[styles.tableCell, styles.colBase]}>
                      {tx.baseAmount ? formatMoney(tx.baseAmount, locale, tx.currency) : '-'}
                    </Text>
                    <Text style={[styles.tableCell, styles.colTax]}>
                      {tx.taxAmount
                        ? `${formatMoney(tx.taxAmount, locale, tx.currency)}${tx.taxPercentage != null ? ` (${tx.taxPercentage}%)` : ''}`
                        : '-'}
                    </Text>
                    <Text style={[styles.tableCell, styles.colAmount, tx.type === 'income' ? styles.amountIncome : styles.amountExpense]}>
                      {tx.type === 'income' ? '+' : '-'}{formatMoney(tx.totalAmount, locale, tx.currency)}
                    </Text>
                  </View>
                ))}
              </View>
            </View>

            {isLastPage && (
              <View style={styles.signatureBox} wrap={false}>
                <Text style={styles.signatureText}>{labels.signature}</Text>
              </View>
            )}

            <View style={styles.footer} fixed>
              <Text style={[styles.footerText, styles.footerDate]}>{labels.generatedOn.replace('{date}', generatedDate)}</Text>
              <Text style={[styles.footerText, styles.footerPage]} render={({ pageNumber, totalPages }) => (
                labels.pageOf.replace('{page}', String(pageNumber)).replace('{totalPages}', String(totalPages))
              )} />
            </View>
          </Page>
        );
      })}
    </Document>
  );
}
