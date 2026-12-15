import Link from 'next/link';

export function FinancialHealthPanel({
  locale,
  farmId,
}: {
  locale: 'es' | 'gl';
  farmId: string;
}) {
  const gl = locale === 'gl';
  return (
    <section className="mt-8 rounded-[1.75rem] border border-primary/20 bg-gradient-to-br from-success-muted via-card to-surface-raised p-6 shadow-sm md:p-8">
      <div className="grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
            {gl ? 'Saúde financeira' : 'Salud financiera'}
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight md:text-3xl">
            {gl ? 'Da actividade diaria a un informe profesional' : 'De la actividad diaria a un informe profesional'}
          </h2>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-muted-foreground">
            {gl ? 'Balance, PyG, sumas e saldos, tesourería, cobros, pagos, IVA, ratios e diagnóstico con trazabilidade ata cada asento.' : 'Balance, PyG, sumas y saldos, tesorería, cobros, pagos, IVA, ratios y diagnóstico con trazabilidad hasta cada asiento.'}
          </p>
        </div>
        <div className="grid w-full grid-cols-2 gap-2 lg:w-auto lg:gap-3">
          <Link href={`/${locale}/dashboard/economy/accounting?farm=${farmId}`} className="flex min-h-12 min-w-0 items-center justify-center rounded-xl bg-primary px-2 py-2.5 text-center text-xs font-bold leading-tight text-primary-foreground shadow-sm hover:opacity-90 sm:px-4 sm:text-sm">
            {gl ? 'Ver informe completo' : 'Ver informe completo'}
          </Link>
          <Link href={`/${locale}/dashboard/economy/forecast?farm=${farmId}`} className="flex min-h-12 min-w-0 items-center justify-center rounded-xl border border-border bg-card px-2 py-2.5 text-center text-xs font-bold leading-tight text-foreground hover:bg-muted sm:px-4 sm:text-sm">
            {gl ? 'Prever o próximo ano' : 'Prever el próximo año'}
          </Link>
        </div>
      </div>
    </section>
  );
}
