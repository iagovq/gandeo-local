import { Document, Page, StyleSheet, Text, View } from '@react-pdf/renderer';

import type { Messages } from '@/lib/i18n/request';

type InvoiceLabels = Messages['dashboard']['closing']['invoicePdf'];

export type InvoicePdfData = {
  invoiceNumber: string;
  date: string;
  farmName: string;
  buyer: string;
  concept: string;
  taxBase: string;
  vatPercentage: number;
  vatAmount: string;
  total: string;
};

const styles = StyleSheet.create({
  page: {
    padding: 42,
    fontFamily: 'Helvetica',
    backgroundColor: '#ffffff',
    color: '#17351f',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottom: '1pt solid #d9e2d8',
    paddingBottom: 18,
    marginBottom: 24,
  },
  brand: { fontSize: 25, fontWeight: 700, color: '#14532d' },
  titleBlock: { alignItems: 'flex-end' },
  title: { fontSize: 16, fontWeight: 700, marginBottom: 5 },
  invoiceNumber: { fontSize: 10, color: '#587052' },
  metaGrid: { flexDirection: 'row', gap: 14, marginBottom: 24 },
  metaCard: {
    flex: 1,
    padding: 14,
    borderRadius: 8,
    border: '1pt solid #d9e2d8',
    backgroundColor: '#f7faf6',
  },
  label: { fontSize: 8, fontWeight: 700, color: '#587052', textTransform: 'uppercase', marginBottom: 5 },
  value: { fontSize: 10, lineHeight: 1.45 },
  concept: { padding: 16, borderRadius: 8, backgroundColor: '#f7faf6', marginBottom: 24 },
  amounts: { marginLeft: 'auto', width: 270 },
  amountRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottom: '1pt solid #e3e8df',
  },
  amountLabel: { fontSize: 10, color: '#3b473b' },
  amountValue: { fontSize: 10, fontWeight: 700 },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 14,
    marginTop: 8,
    borderRadius: 8,
    backgroundColor: '#14532d',
    color: '#ffffff',
  },
  totalLabel: { fontSize: 12, fontWeight: 700 },
  totalValue: { fontSize: 14, fontWeight: 700 },
  disclaimer: {
    position: 'absolute',
    left: 42,
    right: 42,
    bottom: 42,
    paddingTop: 12,
    borderTop: '1pt solid #d9e2d8',
    fontSize: 8,
    lineHeight: 1.45,
    color: '#708070',
  },
});

export function InvoiceDocument({ data, labels }: { data: InvoicePdfData; labels: InvoiceLabels }) {
  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <Text style={styles.brand}>Gandeo</Text>
          <View style={styles.titleBlock}>
            <Text style={styles.title}>{labels.title}</Text>
            <Text style={styles.invoiceNumber}>{data.invoiceNumber}</Text>
          </View>
        </View>

        <View style={styles.metaGrid}>
          <View style={styles.metaCard}>
            <Text style={styles.label}>{labels.date}</Text>
            <Text style={styles.value}>{data.date}</Text>
          </View>
          <View style={styles.metaCard}>
            <Text style={styles.label}>{labels.farm}</Text>
            <Text style={styles.value}>{data.farmName}</Text>
          </View>
          <View style={styles.metaCard}>
            <Text style={styles.label}>{labels.buyer}</Text>
            <Text style={styles.value}>{data.buyer}</Text>
          </View>
        </View>

        <View style={styles.concept}>
          <Text style={styles.label}>{labels.concept}</Text>
          <Text style={styles.value}>{data.concept}</Text>
        </View>

        <View style={styles.amounts}>
          <View style={styles.amountRow}>
            <Text style={styles.amountLabel}>{labels.taxBase}</Text>
            <Text style={styles.amountValue}>{data.taxBase}</Text>
          </View>
          <View style={styles.amountRow}>
            <Text style={styles.amountLabel}>{labels.vat} {data.vatPercentage}%</Text>
            <Text style={styles.amountValue}>{data.vatAmount}</Text>
          </View>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>{labels.total}</Text>
            <Text style={styles.totalValue}>{data.total}</Text>
          </View>
        </View>

        <Text style={styles.disclaimer}>{labels.disclaimer}</Text>
      </Page>
    </Document>
  );
}
