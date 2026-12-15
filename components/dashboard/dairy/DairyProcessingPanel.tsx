'use client';

import { useState } from 'react';
import { ArrowLeftRight, Factory, PackagePlus } from 'lucide-react';

import { completeDairyBatchAction, createDairyBatchAction, createDairyInventoryMovementAction, createDairyProductAction } from '@/app/dashboard/dairy-processing.actions';
import { DairyActionModal, formatDairyCategory } from '@/components/dashboard/dairy/DairyActionModal';
import { DairyTraceabilityPanel } from '@/components/dashboard/dairy/DairyTraceabilityPanel';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import type { DairyProcessingSnapshot } from '@/lib/domain/dairy-processing/dairy-processing.types';
import type { Locale } from '@/lib/i18n/config';
import type { Messages } from '@/lib/i18n/request';

type ProcessingModal = 'product' | 'batch' | 'movement' | null;

const field = 'mt-1 min-h-11 w-full min-w-0 rounded-xl border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary/30';
function Hidden({ farmId, locale }: { farmId: string; locale: Locale }) { return <><input type="hidden" name="farmId" value={farmId} /><input type="hidden" name="locale" value={locale} /></>; }

function BatchForm({ farmId, locale, snapshot, labels }: { farmId: string; locale: Locale; snapshot: DairyProcessingSnapshot; labels: Messages['dashboard']['dairy'] }) {
  const [milkInputRows, setMilkInputRows] = useState([0]);
  const [ingredientRows, setIngredientRows] = useState([0]);
  const [outputRows, setOutputRows] = useState([0]);
  const addRow = (rows: number[], setRows: (rows: number[]) => void) => setRows([...rows, Math.max(-1, ...rows) + 1]);
  const removeRow = (row: number, rows: number[], setRows: (rows: number[]) => void) => {
    if (rows.length > 1) setRows(rows.filter((item) => item !== row));
  };
  const add = locale === 'gl' ? 'Engadir outra' : 'Añadir otra';
  const remove = locale === 'gl' ? 'Quitar' : 'Quitar';

  return (
    <form action={createDairyBatchAction} className="grid min-w-0 gap-4">
      <Hidden farmId={farmId} locale={locale} />
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium sm:col-span-2">{locale === 'gl' ? 'Produto' : 'Producto'}
          <SearchableSelect className={field} name="productId" required><option value="">—</option>{snapshot.products.filter((product) => product.active).map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}</SearchableSelect>
        </label>
        <label className="text-sm font-medium">{locale === 'gl' ? 'Código de elaboración' : 'Código de elaboración'}<input className={field} name="batchCode" required /></label>
        <label className="text-sm font-medium">{locale === 'gl' ? 'Inicio' : 'Inicio'}<input className={field} name="startedAt" type="datetime-local" required /></label>
      </div>

      <fieldset className="grid min-w-0 gap-3 rounded-xl border border-border p-3">
        <legend className="px-1 text-sm font-semibold">{locale === 'gl' ? 'Leite empregado' : 'Leche empleada'}</legend>
        {milkInputRows.map((row, index) => <div className="grid min-w-0 gap-2 rounded-xl border border-border/70 p-3 sm:grid-cols-2" key={row}>
          <label className="text-sm">{locale === 'gl' ? 'Tipo de orixe' : 'Tipo de origen'}<SearchableSelect className={field} name="milkSourceKind" defaultValue="production_record"><option value="production_record">{locale === 'gl' ? 'Produción propia confirmada' : 'Producción propia confirmada'}</option><option value="manual">{locale === 'gl' ? 'Leite externo ou comprado' : 'Leche externa o comprada'}</option></SearchableSelect></label>
          <label className="text-sm">{locale === 'gl' ? 'Rexistro de produción propia' : 'Registro de producción propia'}<SearchableSelect className={field} name="productionRecordId"><option value="">—</option>{snapshot.milkSources.map((source) => <option key={source.id} value={source.id}>{source.recordDate} · {source.liters} l · {source.scope}</option>)}</SearchableSelect></label>
          <label className="text-sm">{locale === 'gl' ? 'Lote ou referencia externa' : 'Lote o referencia externa'}<input className={field} name="milkSourceReference" /></label>
          <label className="text-sm">{locale === 'gl' ? 'Data da leite externa' : 'Fecha de la leche externa'}<input className={field} name="milkCollectedAt" type="datetime-local" /></label>
          <label className="text-sm">{locale === 'gl' ? 'Litros' : 'Litros'}<input className={field} name="milkLiters" type="number" min="0.01" step="0.01" required /></label>
          <button className="mt-1 min-h-11 self-end rounded-xl border border-border px-3 text-sm font-semibold disabled:opacity-40" type="button" disabled={milkInputRows.length === 1} onClick={() => removeRow(row, milkInputRows, setMilkInputRows)} aria-label={`${remove} ${index + 1}`}>{remove}</button>
        </div>)}
        <button className="min-h-11 rounded-xl border border-primary/30 px-3 text-sm font-semibold text-primary" type="button" onClick={() => addRow(milkInputRows, setMilkInputRows)}>{add} {locale === 'gl' ? 'entrada de leite' : 'entrada de leche'}</button>
      </fieldset>

      <fieldset className="grid min-w-0 gap-3 rounded-xl border border-border p-3">
        <legend className="px-1 text-sm font-semibold">{locale === 'gl' ? 'Ingredientes' : 'Ingredientes'}</legend>
        {ingredientRows.map((row, index) => <div className="grid min-w-0 gap-2 sm:grid-cols-2" key={row}>
          <label className="text-sm">{locale === 'gl' ? 'Ingrediente (opcional)' : 'Ingrediente (opcional)'}<input className={field} name="ingredientName" /></label>
          <label className="text-sm">{locale === 'gl' ? 'Cantidade' : 'Cantidad'}<input className={field} name="ingredientQuantity" type="number" min="0.001" step="0.001" /></label>
          <label className="text-sm">{locale === 'gl' ? 'Unidade' : 'Unidad'}<SearchableSelect className={field} name="ingredientUnit" defaultValue="kg"><option value="kg">kg</option><option value="g">g</option><option value="l">l</option><option value="ml">ml</option><option value="unit">unidad</option></SearchableSelect></label>
          <label className="text-sm">{locale === 'gl' ? 'Lote do ingrediente' : 'Lote del ingrediente'}<input className={field} name="ingredientLot" /></label>
          <button className="min-h-11 rounded-xl border border-border px-3 text-sm font-semibold disabled:opacity-40 sm:col-span-2" type="button" disabled={ingredientRows.length === 1} onClick={() => removeRow(row, ingredientRows, setIngredientRows)} aria-label={`${remove} ${index + 1}`}>{remove}</button>
        </div>)}
        <button className="min-h-11 rounded-xl border border-primary/30 px-3 text-sm font-semibold text-primary" type="button" onClick={() => addRow(ingredientRows, setIngredientRows)}>{add} {locale === 'gl' ? 'ingrediente' : 'ingrediente'}</button>
      </fieldset>

      <fieldset className="grid min-w-0 gap-3 rounded-xl border border-border p-3">
        <legend className="px-1 text-sm font-semibold">{locale === 'gl' ? 'Produtos obtidos' : 'Productos obtenidos'}</legend>
        {outputRows.map((row, index) => <div className="grid min-w-0 gap-2 sm:grid-cols-2" key={row}>
          <label className="text-sm">{locale === 'gl' ? 'Produto desta saída' : 'Producto de esta salida'}<SearchableSelect className={field} name="outputProductId" required><option value="">—</option>{snapshot.products.filter((product) => product.active).map((product) => <option key={product.id} value={`${product.id}:${product.baseUnit}`}>{product.name} · {product.baseUnit}</option>)}</SearchableSelect></label>
          <label className="text-sm">{locale === 'gl' ? 'Lote de saída' : 'Lote de salida'}<input className={field} name="outputLotCode" required /></label>
          <label className="text-sm">{locale === 'gl' ? 'Cantidade' : 'Cantidad'}<input className={field} name="outputQuantity" type="number" min="0.001" step="0.001" required /></label>
          <label className="text-sm">{locale === 'gl' ? 'Consumo preferente' : 'Consumo preferente'}<input className={field} name="bestBeforeDate" type="date" /></label>
          <button className="min-h-11 rounded-xl border border-border px-3 text-sm font-semibold disabled:opacity-40 sm:col-span-2" type="button" disabled={outputRows.length === 1} onClick={() => removeRow(row, outputRows, setOutputRows)} aria-label={`${remove} ${index + 1}`}>{remove}</button>
        </div>)}
        <button className="min-h-11 rounded-xl border border-primary/30 px-3 text-sm font-semibold text-primary" type="button" onClick={() => addRow(outputRows, setOutputRows)}>{add} {locale === 'gl' ? 'saída' : 'salida'}</button>
      </fieldset>

      <label className="text-sm font-medium">{locale === 'gl' ? 'Proceso e observacións' : 'Proceso y observaciones'}<textarea className={`${field} min-h-20`} name="processNotes" /></label>
      <div className="flex justify-end">
        <button className="min-h-11 rounded-xl bg-primary px-5 font-bold text-primary-foreground" type="submit">{labels.common.saveDraft}</button>
      </div>
    </form>
  );
}

export function DairyProcessingPanel({
  farmId,
  locale,
  snapshot,
  labels,
}: {
  farmId: string;
  locale: Locale;
  snapshot: DairyProcessingSnapshot;
  labels: Messages['dashboard']['dairy'];
}) {
  const [activeModal, setActiveModal] = useState<ProcessingModal>(null);
  const stockOutputs = snapshot.batches.flatMap((batch) => batch.outputs.map((output) => ({ batch, output }))).filter(({ batch }) => batch.status === 'completed');
  const productName = (productId: string) => snapshot.products.find((product) => product.id === productId)?.name ?? productId;

  return (
    <section className="min-w-0 rounded-[1.75rem] border border-border bg-card p-4 shadow-sm sm:p-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="text-2xl font-bold">{labels.processing.title}</h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">{labels.processing.description}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveModal('product')}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-bold text-primary-foreground transition hover:bg-primary/90"
          >
            <PackagePlus className="h-4 w-4" aria-hidden="true" />
            {locale === 'gl' ? 'Novo produto' : 'Nuevo producto'}
          </button>
          <button
            type="button"
            onClick={() => setActiveModal('batch')}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-background px-4 py-2 text-sm font-semibold text-foreground transition hover:bg-muted"
          >
            <Factory className="h-4 w-4 text-primary" aria-hidden="true" />
            {locale === 'gl' ? 'Nova elaboración' : 'Nueva elaboración'}
          </button>
          <button
            type="button"
            onClick={() => setActiveModal('movement')}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-background px-4 py-2 text-sm font-semibold text-foreground transition hover:bg-muted"
          >
            <ArrowLeftRight className="h-4 w-4 text-primary" aria-hidden="true" />
            {locale === 'gl' ? 'Movemento de existencias' : 'Movimiento de existencias'}
          </button>
        </div>
      </div>

      <p className="mt-4 rounded-2xl border border-warning/30 bg-warning-muted p-4 text-sm leading-6">
        {labels.processing.legalBoundary}
      </p>

      <div className="mt-6 overflow-x-auto rounded-2xl border border-border">
        <table className="w-full min-w-[36rem] text-left text-sm">
          <caption className="sr-only">Existencias</caption>
          <thead className="bg-muted/60 text-xs uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="px-4 py-3">{locale === 'gl' ? 'Produto' : 'Producto'}</th>
              <th className="px-4 py-3">Categoría</th>
              <th className="px-4 py-3">Existencias</th>
            </tr>
          </thead>
          <tbody>
            {snapshot.products.map((product) => (
              <tr className="border-t border-border" key={product.id}>
                <td className="px-4 py-3 font-semibold">{product.name}</td>
                <td className="px-4 py-3">{formatDairyCategory(product.category, locale)}</td>
                <td className="px-4 py-3 tabular-nums">{snapshot.stockByProduct[product.id] ?? 0} {product.baseUnit}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-6">
        {snapshot.batches.filter((batch) => ['draft', 'in_progress'].includes(batch.status)).map((batch) => (
          <form action={completeDairyBatchAction} className="mb-2 flex items-center justify-between gap-3 rounded-xl border border-border p-3" key={batch.id}>
            <Hidden farmId={farmId} locale={locale} />
            <input type="hidden" name="batchId" value={batch.id} />
            <span className="min-w-0 truncate font-semibold">{batch.batchCode}</span>
            <button className="min-h-11 shrink-0 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground" type="submit">Completar</button>
          </form>
        ))}
      </div>

      <DairyTraceabilityPanel farmId={farmId} locale={locale} batches={snapshot.batches} movements={snapshot.movements} />

      <DairyActionModal open={activeModal === 'product'} title={locale === 'gl' ? 'Novo produto' : 'Nuevo producto'} onClose={() => setActiveModal(null)}>
        <form action={createDairyProductAction} className="grid gap-3">
          <Hidden farmId={farmId} locale={locale} />
          <label className="text-sm font-medium">{locale === 'gl' ? 'Nome' : 'Nombre'}<input className={field} name="name" required /></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-medium">{locale === 'gl' ? 'Categoría' : 'Categoría'}<SearchableSelect className={field} name="category" defaultValue="milk"><option value="milk">{locale === 'gl' ? 'Leite' : 'Leche'}</option><option value="cheese">{locale === 'gl' ? 'Queixo' : 'Queso'}</option><option value="yogurt">{locale === 'gl' ? 'Iogur' : 'Yogur'}</option><option value="kefir">Kéfir</option><option value="butter">{locale === 'gl' ? 'Manteiga' : 'Mantequilla'}</option><option value="cream">Nata</option><option value="ice_cream">{locale === 'gl' ? 'Xeado' : 'Helado'}</option><option value="curd">{locale === 'gl' ? 'Callada' : 'Cuajada'}</option><option value="whey">{locale === 'gl' ? 'Soro' : 'Suero'}</option><option value="other">{locale === 'gl' ? 'Outro' : 'Otro'}</option></SearchableSelect></label>
            <label className="text-sm font-medium">{locale === 'gl' ? 'Unidade' : 'Unidad'}<SearchableSelect className={field} name="baseUnit" defaultValue="kg"><option value="kg">kg</option><option value="l">l</option><option value="unit">{locale === 'gl' ? 'unidades' : 'unidades'}</option></SearchableSelect></label>
          </div>
          <label className="text-sm font-medium">{locale === 'gl' ? 'Notas' : 'Notas'}<textarea className={`${field} min-h-20`} name="notes" /></label>
          <div className="flex justify-end pt-2">
            <button className="min-h-11 rounded-xl bg-primary px-5 font-bold text-primary-foreground" type="submit">{labels.common.add}</button>
          </div>
        </form>
      </DairyActionModal>

      <DairyActionModal open={activeModal === 'batch'} title={locale === 'gl' ? 'Nova elaboración' : 'Nueva elaboración'} onClose={() => setActiveModal(null)} maxWidthClass="max-w-3xl">
        <BatchForm farmId={farmId} locale={locale} snapshot={snapshot} labels={labels} />
      </DairyActionModal>

      <DairyActionModal open={activeModal === 'movement'} title={locale === 'gl' ? 'Movemento de existencias' : 'Movimiento de existencias'} onClose={() => setActiveModal(null)}>
        <form action={createDairyInventoryMovementAction} className="grid gap-3">
          <Hidden farmId={farmId} locale={locale} />
          <label className="text-sm font-medium">{locale === 'gl' ? 'Lote de produto' : 'Lote de producto'}<SearchableSelect className={field} name="movementOutputId" required><option value="">—</option>{stockOutputs.map(({ output }) => <option key={output.id} value={`${output.id}:${output.unit}`}>{productName(output.productId)} · {output.lotCode} · {snapshot.stockByOutput[output.id ?? ''] ?? 0} {output.unit}</option>)}</SearchableSelect></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-medium">{locale === 'gl' ? 'Tipo' : 'Tipo'}<SearchableSelect className={field} name="type" defaultValue="sale"><option value="sale">{locale === 'gl' ? 'Venda' : 'Venta'}</option><option value="own_use">Consumo propio</option><option value="sample">{locale === 'gl' ? 'Mostra' : 'Muestra'}</option><option value="loss">{locale === 'gl' ? 'Perda' : 'Merma'}</option><option value="discard">Descarte</option><option value="return">Devolución</option><option value="adjustment_in">{locale === 'gl' ? 'Axuste de entrada' : 'Ajuste de entrada'}</option><option value="adjustment_out">{locale === 'gl' ? 'Axuste de saída' : 'Ajuste de salida'}</option></SearchableSelect></label>
            <label className="text-sm font-medium">{locale === 'gl' ? 'Cantidade' : 'Cantidad'}<input className={field} name="quantity" type="number" min="0.001" step="0.001" required /></label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-medium">{locale === 'gl' ? 'Data' : 'Fecha'}<input className={field} name="occurredAt" type="datetime-local" required /></label>
            <label className="text-sm font-medium">{locale === 'gl' ? 'Destino ou cliente' : 'Destino o cliente'}<input className={field} name="destination" /></label>
          </div>
          <label className="text-sm font-medium">{locale === 'gl' ? 'Motivo do axuste ou excepción' : 'Motivo del ajuste o excepción'}<textarea className={`${field} min-h-20`} name="adjustmentReason" /></label>
          <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="allowNegative" />{locale === 'gl' ? 'Permitir excepción auditada de stock negativo' : 'Permitir excepción auditada de stock negativo'}</label>
          <div className="flex justify-end pt-2">
            <button className="min-h-11 rounded-xl bg-primary px-5 font-bold text-primary-foreground" type="submit">{labels.common.add}</button>
          </div>
        </form>
      </DairyActionModal>
    </section>
  );
}
