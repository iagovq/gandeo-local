import { Document, Page, Text, View, StyleSheet } from '@react-pdf/renderer';
import type { VeterinaryTreatmentsData } from '@/lib/domain/reports/official-books.service';
import type { Locale } from '@/lib/i18n/config';
import { getIntlLocale } from '@/lib/i18n/intl';
import type { Messages } from '@/lib/i18n/request';

const styles = StyleSheet.create({
  page: {
    paddingTop: 30,
    paddingHorizontal: 30,
    paddingBottom: 62,
    fontFamily: 'Helvetica',
    backgroundColor: '#ffffff',
    color: '#0f172a',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 30,
    borderBottom: '1pt solid #e2e8f0',
    paddingBottom: 15,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0f172a',
  },
  headerSubtitle: {
    fontSize: 10,
    color: '#64748b',
  },
  section: {
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    marginBottom: 10,
    color: '#0f172a',
  },
  table: {
    width: '100%',
    marginBottom: 20,
  },
  tableHeader: {
    flexDirection: 'row',
    borderBottom: '1pt solid #cbd5e1',
    paddingBottom: 4,
    marginBottom: 4,
  },
  tableHeaderCell: {
    fontSize: 8,
    fontWeight: 'bold',
    color: '#64748b',
    textTransform: 'uppercase',
  },
  tableRow: {
    flexDirection: 'row',
    borderBottom: '1pt solid #f1f5f9',
    paddingVertical: 6,
  },
  tableCell: {
    fontSize: 9,
    color: '#334155',
  },
  colDate: { width: '10%' },
  colTag: { width: '15%' },
  colDisease: { width: '20%' },
  colMeds: { width: '25%' },
  colDosage: { width: '10%' },
  colWithdrawal: { width: '20%' },
  footer: {
    position: 'absolute',
    bottom: 30,
    left: 30,
    right: 30,
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTop: '1pt solid #e2e8f0',
    paddingTop: 10,
  },
  footerText: {
    fontSize: 8,
    color: '#94a3b8',
  },
  footerDate: { width: '72%' },
  footerPage: { width: '28%', textAlign: 'right' },
});

type VeterinaryTreatmentsPdfLabels = Messages['dashboard']['closing']['officialBooks']['treatmentsPdf'];

function formatDate(dateStr: string | null, locale: Locale) {
  if (!dateStr) return '-';
  const date = new Date(dateStr);
  return new Intl.DateTimeFormat(getIntlLocale(locale)).format(date);
}

function paginateTreatments(data: VeterinaryTreatmentsData['treatments']) {
  if (data.length === 0) return [[]];
  return Array.from(
    { length: Math.ceil(data.length / 14) },
    (_, index) => data.slice(index * 14, (index + 1) * 14),
  );
}

export function VeterinaryTreatmentsDocument({
  data,
  locale,
  labels,
}: {
  data: VeterinaryTreatmentsData;
  locale: Locale;
  labels: VeterinaryTreatmentsPdfLabels;
}) {
  const generatedDate = new Intl.DateTimeFormat(getIntlLocale(locale), {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(new Date(data.generatedAt));

  const treatmentPages = paginateTreatments(data.treatments);

  return (
    <Document>
      {treatmentPages.map((treatments, pageIndex) => (
        <Page size="A4" orientation="landscape" style={styles.page} key={`treatments-page-${pageIndex}`}>
          <View style={styles.header}>
            <View>
              <Text style={styles.headerTitle}>{labels.title}</Text>
              <Text style={styles.headerSubtitle}>{labels.farmRega.replace('{rega}', data.farmId)}</Text>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{labels.registeredTreatments}</Text>
            <View style={styles.table}>
              <View style={styles.tableHeader}>
                <Text style={[styles.tableHeaderCell, styles.colDate]}>{labels.date}</Text>
                <Text style={[styles.tableHeaderCell, styles.colTag]}>{labels.earTag}</Text>
                <Text style={[styles.tableHeaderCell, styles.colDisease]}>{labels.reason}</Text>
                <Text style={[styles.tableHeaderCell, styles.colMeds]}>{labels.medication}</Text>
                <Text style={[styles.tableHeaderCell, styles.colDosage]}>{labels.dose}</Text>
                <Text style={[styles.tableHeaderCell, styles.colWithdrawal]}>{labels.withdrawal}</Text>
              </View>

              {data.treatments.length === 0 && (
                <View style={styles.tableRow}>
                  <Text style={styles.tableCell}>{labels.noTreatments}</Text>
                </View>
              )}

              {treatments.map((treatment) => (
                <View style={styles.tableRow} key={treatment.id} wrap={false}>
                  <Text style={[styles.tableCell, styles.colDate]}>{formatDate(treatment.treatmentDate, locale)}</Text>
                  <Text style={[styles.tableCell, styles.colTag]}>{treatment.animalEarTag}</Text>
                  <Text style={[styles.tableCell, styles.colDisease]}>{treatment.description}</Text>
                  <Text style={[styles.tableCell, styles.colMeds]}>
                    {treatment.medication?.name ?? '-'}
                  </Text>
                  <Text style={[styles.tableCell, styles.colDosage]}>{treatment.dosage ?? '-'}</Text>
                  <Text style={[styles.tableCell, styles.colWithdrawal]}>
                    {labels.meat}: {treatment.medication?.withdrawalDaysMeat ?? 0} {labels.daysAbbreviation} | {labels.milk}: {treatment.medication?.withdrawalDaysMilk ?? 0} {labels.daysAbbreviation}
                  </Text>
                </View>
              ))}
            </View>
          </View>

          <View style={styles.footer} fixed>
            <Text style={[styles.footerText, styles.footerDate]}>{labels.generatedOn.replace('{date}', generatedDate)}</Text>
            <Text style={[styles.footerText, styles.footerPage]} render={({ pageNumber, totalPages }) => (
              labels.pageOf.replace('{page}', String(pageNumber)).replace('{totalPages}', String(totalPages))
            )} />
          </View>
        </Page>
      ))}
    </Document>
  );
}
