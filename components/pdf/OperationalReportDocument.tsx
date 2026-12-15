import { Document, Page, Text, View, StyleSheet } from '@react-pdf/renderer';
import type { OperationalReportResult } from '@/lib/domain/reports/operational-report.types';
import type { Locale } from '@/lib/i18n/config';

const styles = StyleSheet.create({
  page: { padding: 28, fontFamily: 'Helvetica', fontSize: 8, color: '#26342d' },
  title: { fontSize: 18, fontWeight: 700, color: '#1f4d3a', marginBottom: 6 },
  meta: { color: '#68766e', marginBottom: 3 },
  note: { marginTop: 8, color: '#59665f', fontSize: 7 },
  table: { marginTop: 14, borderTopWidth: 1, borderLeftWidth: 1, borderColor: '#dce5dd' },
  row: { flexDirection: 'row', minHeight: 22, borderBottomWidth: 1, borderColor: '#dce5dd' },
  header: { backgroundColor: '#edf3ee', fontWeight: 700, color: '#1f4d3a' },
  cell: { flexGrow: 1, flexBasis: 0, paddingVertical: 5, paddingHorizontal: 4, borderRightWidth: 1, borderColor: '#dce5dd', overflow: 'hidden' },
  chart: { marginTop: 12, marginBottom: 2, padding: 8, borderWidth: 1, borderColor: '#dce5dd', borderRadius: 4 },
  chartTitle: { marginBottom: 7, fontSize: 8, fontWeight: 700, color: '#1f4d3a' },
  chartRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  chartLabel: { width: 112, fontSize: 7, color: '#59665f' },
  chartTrack: { width: 260, height: 8, backgroundColor: '#edf3ee' },
  chartBar: { height: 8, backgroundColor: '#1f4d3a' },
  chartValue: { width: 32, paddingLeft: 5, fontSize: 7, color: '#26342d' },
  footer: { position: 'absolute', bottom: 14, left: 28, right: 28, textAlign: 'right', color: '#7b877f', fontSize: 7 },
});

function printable(value: unknown, locale: Locale) {
  if (value == null || value === '') return '—';
  if (typeof value === 'boolean') return value ? (locale === 'gl' ? 'Si' : 'Sí') : (locale === 'gl' ? 'Non' : 'No');
  if (typeof value === 'number') return new Intl.NumberFormat(locale === 'gl' ? 'gl-ES' : 'es-ES', { maximumFractionDigits: 2 }).format(value);
  return String(value);
}

export function OperationalReportDocument({
  report,
  farmName,
  locale,
  labels,
}: {
  report: OperationalReportResult;
  farmName: string;
  locale: Locale;
  labels: { fields: Record<string, string>; values: Record<string, string>; generatedAt: string; reportFor: string; page: string; notesTitle: string; chartCount: string };
}) {
  const localeTag = locale === 'gl' ? 'gl-ES' : 'es-ES';
  const generatedAt = new Intl.DateTimeFormat(localeTag, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(report.generatedAt));
  const groupCounts = new Map<string, number>();
  if (report.display === 'bar' && report.groupField) {
    for (const row of report.rows) {
      const key = String(row[report.groupField] ?? '—');
      groupCounts.set(key, (groupCounts.get(key) ?? 0) + 1);
    }
  }
  const chartRows = [...groupCounts.entries()].sort((left, right) => right[1] - left[1]).slice(0, 20);
  const chartMax = Math.max(1, ...chartRows.map(([, count]) => count));

  return (
    <Document title={report.title} author="Gandeo">
      <Page size="A4" orientation="landscape" style={styles.page} wrap>
        <Text style={styles.title}>{report.title}</Text>
        <Text style={styles.meta}>{labels.reportFor}: {farmName}</Text>
        <Text style={styles.meta}>{labels.generatedAt}: {generatedAt}</Text>
        {report.groupField && report.display === 'bar' && chartRows.length > 0 ? (
          <View style={styles.chart}>
            <Text style={styles.chartTitle}>{labels.fields[report.groupField] ?? report.groupField} · {labels.chartCount}</Text>
            {chartRows.map(([key, count]) => (
              <View key={key} style={styles.chartRow}>
                <Text style={styles.chartLabel}>{labels.values[key] ?? key}</Text>
                <View style={styles.chartTrack}><View style={[styles.chartBar, { width: `${Math.max(2, (count / chartMax) * 100)}%` }]} /></View>
                <Text style={styles.chartValue}>{count}</Text>
              </View>
            ))}
          </View>
        ) : null}
        <View style={styles.table}>
          <View style={[styles.row, styles.header]} fixed>
            {report.columns.map((column) => <Text key={column} style={styles.cell}>{labels.fields[column] ?? column}</Text>)}
          </View>
          {report.rows.map((row, rowIndex) => (
            <View key={`${rowIndex}-${String(row[report.columns[0]])}`} style={styles.row} wrap={false}>
              {report.columns.map((column) => <Text key={column} style={styles.cell}>{printable(row[column], locale)}</Text>)}
            </View>
          ))}
        </View>
        {report.notes.length > 0 ? (
          <View>
            <Text style={[styles.note, { fontWeight: 700, marginTop: 12 }]}>{labels.notesTitle}</Text>
            {report.notes.map((note, index) => <Text key={index} style={styles.note}>{note}</Text>)}
          </View>
        ) : null}
        <Text style={styles.footer} render={({ pageNumber, totalPages }) => `${labels.page} ${pageNumber} / ${totalPages}`} fixed />
      </Page>
    </Document>
  );
}
