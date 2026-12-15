import { Document, Page, StyleSheet, Text, View } from '@react-pdf/renderer';

import type { FinancialRatio, StatementLine } from '@/lib/domain/accounting/reports/financial-report.types';

const styles = StyleSheet.create({
  page: { padding: 38, fontFamily: 'Helvetica', color: '#17352e', fontSize: 9 },
  eyebrow: { color: '#39705e', fontSize: 9, letterSpacing: 1.2, marginBottom: 8 },
  title: { fontSize: 25, fontWeight: 700, marginBottom: 5 },
  subtitle: { color: '#587069', marginBottom: 22 },
  heading: { fontSize: 15, fontWeight: 700, marginTop: 14, marginBottom: 5 },
  description: { color: '#587069', lineHeight: 1.45, marginBottom: 12 },
  summaryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  summaryCard: { width: '48%', backgroundColor: '#eef5e6', borderRadius: 8, padding: 10 },
  summaryLabel: { color: '#587069', fontSize: 8, marginBottom: 4 },
  summaryValue: { fontSize: 13, fontWeight: 700 },
  section: { border: '0.7pt solid #d7e1dc', borderRadius: 8, padding: 11, marginBottom: 12 },
  sectionTitle: { fontSize: 11, fontWeight: 700, marginBottom: 7 },
  row: { flexDirection: 'row', justifyContent: 'space-between', borderBottom: '0.5pt solid #d7e1dc', paddingVertical: 5 },
  rowLabel: { flex: 1, paddingRight: 10 },
  rowValue: { width: 90, textAlign: 'right' },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', borderTop: '1pt solid #17352e', paddingTop: 6, marginTop: 4, fontWeight: 700 },
  twoColumns: { flexDirection: 'row', gap: 10 },
  column: { flex: 1 },
  tableHeader: { flexDirection: 'row', backgroundColor: '#eef5e6', paddingVertical: 5, paddingHorizontal: 5, fontWeight: 700 },
  tableRow: { flexDirection: 'row', borderBottom: '0.5pt solid #d7e1dc', paddingVertical: 5, paddingHorizontal: 5 },
  code: { width: 48 },
  name: { flex: 1 },
  amount: { width: 78, textAlign: 'right' },
  note: { color: '#66756f', fontSize: 8, lineHeight: 1.45, marginTop: 18 },
  status: { color: '#39705e', fontWeight: 700 },
});

type BalanceSection = { lines: StatementLine[]; totalCents: number };
type FormalBalance = {
  assets: { nonCurrent: BalanceSection; current: BalanceSection };
  equity: BalanceSection;
  liabilities: { nonCurrent: BalanceSection; current: BalanceSection };
  totalAssetsCents: number;
  totalEquityAndLiabilitiesCents: number;
  balanced: boolean;
};
type Pnl = { lines: StatementLine[]; revenueCents: number; expensesCents: number; profitCents: number };
type EquityChanges = { openingEquityCents: number | null; ownerMovementsCents: number; resultCents: number; closingEquityCents: number };
type CashFlow = { inflowsCents: number; outflowsCents: number; netCashFlowCents: number };
type Trial = { lines: Array<{ code: string; label: string; debitCents: number; creditCents: number; balanceCents: number }>; totalDebitCents: number; totalCreditCents: number };

type Bundle = {
  entityName: string;
  from: string;
  to: string;
  generatedAt: string;
  summary: Array<{ label: string; value: string }>;
  formalBalance: FormalBalance;
  pnl: Pnl;
  equityChanges: EquityChanges;
  cashFlow: CashFlow;
  trialBalance: Trial;
  ratios: FinancialRatio[];
};

const money = (cents: number | null) => cents === null ? '—' : `${(cents / 100).toFixed(2)} €`;

function LineRows({ lines }: { lines: StatementLine[] }) {
  return <>{lines.map((line) => <View key={line.code} style={styles.row}><Text style={styles.rowLabel}>{line.code} · {line.label}</Text><Text style={styles.rowValue}>{money(line.currentCents)}</Text></View>)}</>;
}

function BalanceBlock({ title, section }: { title: string; section: BalanceSection }) {
  return <View style={styles.section}><Text style={styles.sectionTitle}>{title} · {money(section.totalCents)}</Text>{section.lines.length ? <LineRows lines={section.lines} /> : <Text>—</Text>}</View>;
}

function Footer() {
  return <Text style={styles.note}>Documento preparatorio. Los importes proceden de asientos publicados. No sustituye la revisión de la asesoría ni una presentación fiscal.</Text>;
}

export function FinancialReportDocument({ bundle }: { bundle: Bundle }) {
  return (
    <Document title={`Informe financiero · ${bundle.entityName}`}>
      <Page size="A4" style={styles.page}>
        <Text style={styles.eyebrow}>GANDEO · INFORME FINANCIERO PROFESIONAL</Text>
        <Text style={styles.title}>{bundle.entityName}</Text>
        <Text style={styles.subtitle}>{bundle.from} — {bundle.to} · Generado {bundle.generatedAt.slice(0, 10)}</Text>
        <Text style={styles.heading}>Resumen ejecutivo</Text>
        <Text style={styles.description}>Vista general de los principales importes publicados del periodo.</Text>
        <View style={styles.summaryGrid}>{bundle.summary.map((row) => <View key={row.label} style={styles.summaryCard}><Text style={styles.summaryLabel}>{row.label}</Text><Text style={styles.summaryValue}>{row.value}</Text></View>)}</View>
        <Text style={styles.heading}>Alcance del informe</Text>
        <Text style={styles.description}>Estados preparados desde el libro diario publicado, con importes en euros y trazabilidad hasta la cuenta y el asiento de origen.</Text>
        <View style={styles.section}><Text style={styles.sectionTitle}>Lectura del balance</Text><Text>El activo debe coincidir con el patrimonio neto más el pasivo.</Text><Text style={styles.status}>{bundle.formalBalance.balanced ? 'Balance cuadrado' : 'Revisar descuadre'}</Text></View>
        <Footer />
      </Page>

      <Page size="A4" style={styles.page}>
        <Text style={styles.eyebrow}>01 · BALANCE</Text>
        <Text style={styles.title}>Estado de situación financiera</Text>
        <Text style={styles.description}>Qué posee la explotación, qué debe y qué parte pertenece al titular.</Text>
        <View style={styles.twoColumns}>
          <View style={styles.column}>
            <Text style={styles.heading}>Activo</Text>
            <BalanceBlock title="Activo no corriente" section={bundle.formalBalance.assets.nonCurrent} />
            <BalanceBlock title="Activo corriente" section={bundle.formalBalance.assets.current} />
            <View style={styles.totalRow}><Text>Total activo</Text><Text>{money(bundle.formalBalance.totalAssetsCents)}</Text></View>
          </View>
          <View style={styles.column}>
            <Text style={styles.heading}>Patrimonio neto y pasivo</Text>
            <BalanceBlock title="Patrimonio neto" section={bundle.formalBalance.equity} />
            <BalanceBlock title="Pasivo no corriente" section={bundle.formalBalance.liabilities.nonCurrent} />
            <BalanceBlock title="Pasivo corriente" section={bundle.formalBalance.liabilities.current} />
            <View style={styles.totalRow}><Text>Total patrimonio neto y pasivo</Text><Text>{money(bundle.formalBalance.totalEquityAndLiabilitiesCents)}</Text></View>
          </View>
        </View>
        <Footer />
      </Page>

      <Page size="A4" style={styles.page}>
        <Text style={styles.eyebrow}>02 · RESULTADO Y TESORERÍA</Text>
        <Text style={styles.title}>Resultado, patrimonio y efectivo</Text>
        <View style={styles.section}><Text style={styles.sectionTitle}>Cuenta de pérdidas y ganancias</Text><LineRows lines={bundle.pnl.lines} /></View>
        <View style={styles.twoColumns}>
          <View style={styles.column}><View style={styles.section}><Text style={styles.sectionTitle}>Estado de cambios en el patrimonio neto</Text><View style={styles.row}><Text style={styles.rowLabel}>Patrimonio neto inicial</Text><Text style={styles.rowValue}>{money(bundle.equityChanges.openingEquityCents)}</Text></View><View style={styles.row}><Text style={styles.rowLabel}>Aportaciones y movimientos del titular</Text><Text style={styles.rowValue}>{money(bundle.equityChanges.ownerMovementsCents)}</Text></View><View style={styles.row}><Text style={styles.rowLabel}>Resultado del ejercicio</Text><Text style={styles.rowValue}>{money(bundle.equityChanges.resultCents)}</Text></View><View style={styles.totalRow}><Text>Patrimonio neto final</Text><Text>{money(bundle.equityChanges.closingEquityCents)}</Text></View></View></View>
          <View style={styles.column}><View style={styles.section}><Text style={styles.sectionTitle}>Estado de flujos de efectivo</Text><View style={styles.row}><Text style={styles.rowLabel}>Entradas de efectivo</Text><Text style={styles.rowValue}>{money(bundle.cashFlow.inflowsCents)}</Text></View><View style={styles.row}><Text style={styles.rowLabel}>Salidas de efectivo</Text><Text style={styles.rowValue}>{money(-bundle.cashFlow.outflowsCents)}</Text></View><View style={styles.totalRow}><Text>Flujo neto</Text><Text>{money(bundle.cashFlow.netCashFlowCents)}</Text></View></View></View>
        </View>
        <Footer />
      </Page>

      <Page size="A4" style={styles.page}>
        <Text style={styles.eyebrow}>03 · DETALLE E INDICADORES</Text>
        <Text style={styles.title}>Sumas, saldos e indicadores</Text>
        <View style={styles.section}><Text style={styles.sectionTitle}>Balance de sumas y saldos</Text><View style={styles.tableHeader}><Text style={styles.code}>Cuenta</Text><Text style={styles.name}>Nombre</Text><Text style={styles.amount}>Debe</Text><Text style={styles.amount}>Haber</Text><Text style={styles.amount}>Saldo</Text></View>{bundle.trialBalance.lines.map((line) => <View key={line.code} style={styles.tableRow}><Text style={styles.code}>{line.code}</Text><Text style={styles.name}>{line.label}</Text><Text style={styles.amount}>{money(line.debitCents)}</Text><Text style={styles.amount}>{money(line.creditCents)}</Text><Text style={styles.amount}>{money(line.balanceCents)}</Text></View>)}<View style={styles.totalRow}><Text>Totales</Text><Text>{money(bundle.trialBalance.totalDebitCents)} · {money(bundle.trialBalance.totalCreditCents)}</Text></View></View>
        <View style={styles.section}><Text style={styles.sectionTitle}>Indicadores financieros</Text>{bundle.ratios.map((ratio) => <View key={ratio.id} style={styles.row}><Text style={styles.rowLabel}>{ratio.label} · {ratio.status}</Text><Text style={styles.rowValue}>{ratio.value === null ? '—' : ratio.unit === 'percent' ? `${(ratio.value * 100).toFixed(2)} %` : ratio.value.toFixed(2)}</Text></View>)}</View>
        <Footer />
      </Page>
    </Document>
  );
}
