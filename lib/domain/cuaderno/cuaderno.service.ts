import { localizePath } from '@/lib/i18n/navigation';
import { createClient } from '@/lib/supabase/server';
import { buildCuadernoTimeline, type CuadernoEntry, type CuadernoEntryCategory, type CuadernoEntrySource } from '@/lib/domain/cuaderno/cuaderno-entries';
import type { Locale } from '@/lib/i18n/config';

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

type CuadernoOptions = {
  since?: string;
  limit?: number;
  pastureId?: string;
};

type Row = Record<string, unknown>;
type QueryResult = { data: unknown; error: unknown };

const copy = {
  es: {
    document: 'Documento',
    income: 'Ingreso',
    expense: 'Gasto',
    animalCreated: 'Animal registrado',
    animalEvent: 'Evento del animal',
    animalNote: 'Nota del animal',
    lotEntry: 'Entrada en lote',
    lotExit: 'Salida de lote',
    treatment: 'Tratamiento veterinario',
    heat: 'Celo detectado',
    breeding: 'Reproducción',
    pregnancy: 'Control de gestación',
    birth: 'Parto registrado',
    weight: 'Pesada registrada',
    feedIn: 'Entrada de pienso',
    feedOut: 'Salida de pienso',
    feedAdjustment: 'Ajuste de pienso',
    feedRecord: 'Registro de alimentación',
    dairyActivity: 'Actividad de leche',
    fieldActivity: 'Actividad de finca',
    task: 'Tarea de campo',
    grazing: 'Pastoreo',
    rest: 'Descanso de parcela',
    closure: 'Cierre de parcela',
    rotation: 'Rotación de parcela',
    calendar: 'Evento planificado',
    animalEventTypes: {
      created: 'Alta de animal',
      updated: 'Ficha actualizada',
      status_changed: 'Cambio de estado',
      note: 'Nota del animal',
      retired: 'Baja de animal',
    },
    fieldActivityTypes: {
      mowing: 'Siega',
      fertilization: 'Fertilización',
      seeding: 'Siembra',
      fencing: 'Cerramiento',
      irrigation: 'Riego',
      inspection: 'Revisión',
      grazing: 'Pastoreo',
      sector_change: 'Cambio de sector',
      note: 'Nota',
      incident: 'Incidencia',
      other: 'Otra actividad',
    },
    dairyActivityTypes: {
      milking: 'Producción de leche',
      milk_discard: 'Leche descartada',
      milk_separation: 'Leche separada',
      tank_cleaning: 'Limpieza de tanque',
      quality_sample: 'Analítica de leche',
      pickup: 'Recogida de leche',
      udder_observation: 'Observación de ubre',
      processing: 'Elaboración de derivados',
      other: 'Actividad de leche',
    },
    documentTypes: {
      invoice_purchase: 'Factura de compra',
      invoice_sale: 'Factura de venta',
      delivery_note: 'Albarán',
      health_document: 'Documento sanitario',
      prescription: 'Receta',
      guide: 'Guía',
      dib: 'DIB',
      generated_invoice: 'Factura generada',
      generated_monthly_report: 'Informe mensual',
      other: 'Otro documento',
      unknown: 'Documento',
    },
  },
  gl: {
    document: 'Documento',
    income: 'Ingreso',
    expense: 'Gasto',
    animalCreated: 'Animal rexistrado',
    animalEvent: 'Evento do animal',
    animalNote: 'Nota do animal',
    lotEntry: 'Entrada en lote',
    lotExit: 'Saída de lote',
    treatment: 'Tratamento veterinario',
    heat: 'Celo detectado',
    breeding: 'Reprodución',
    pregnancy: 'Control de xestación',
    birth: 'Parto rexistrado',
    weight: 'Pesada rexistrada',
    feedIn: 'Entrada de penso',
    feedOut: 'Saída de penso',
    feedAdjustment: 'Axuste de penso',
    feedRecord: 'Rexistro de alimentación',
    dairyActivity: 'Actividade de leite',
    fieldActivity: 'Actividade de finca',
    task: 'Tarefa de campo',
    grazing: 'Pastoreo',
    rest: 'Descanso de parcela',
    closure: 'Peche de parcela',
    rotation: 'Rotación de parcela',
    calendar: 'Evento planificado',
    animalEventTypes: {
      created: 'Alta de animal',
      updated: 'Ficha actualizada',
      status_changed: 'Cambio de estado',
      note: 'Nota do animal',
      retired: 'Baixa de animal',
    },
    fieldActivityTypes: {
      mowing: 'Segado',
      fertilization: 'Fertilización',
      seeding: 'Sementeira',
      fencing: 'Peche',
      irrigation: 'Rego',
      inspection: 'Revisión',
      grazing: 'Pastoreo',
      sector_change: 'Cambio de sector',
      note: 'Nota',
      incident: 'Incidencia',
      other: 'Outra actividade',
    },
    dairyActivityTypes: {
      milking: 'Produción de leite',
      milk_discard: 'Leite descartado',
      milk_separation: 'Leite separado',
      tank_cleaning: 'Limpeza de tanque',
      quality_sample: 'Analítica de leite',
      pickup: 'Recollida de leite',
      udder_observation: 'Observación do ubre',
      processing: 'Elaboración de derivados',
      other: 'Actividade de leite',
    },
    documentTypes: {
      invoice_purchase: 'Factura de compra',
      invoice_sale: 'Factura de venda',
      delivery_note: 'Albará',
      health_document: 'Documento sanitario',
      prescription: 'Receita',
      guide: 'Guía',
      dib: 'DIB',
      generated_invoice: 'Factura xerada',
      generated_monthly_report: 'Informe mensual',
      other: 'Outro documento',
      unknown: 'Documento',
    },
  },
} as const;

function value(row: Row, key: string) {
  const result = row[key];
  return result == null ? null : String(result);
}

function relationName(row: Row, key: string) {
  const relation = row[key];
  const item = Array.isArray(relation) ? relation[0] : relation;
  return item && typeof item === 'object' && 'name' in item && typeof item.name === 'string' ? item.name : null;
}

function relationRows(row: Row, key: string): Row[] {
  const relation = row[key];
  if (Array.isArray(relation)) return relation.filter((item): item is Row => Boolean(item) && typeof item === 'object');
  return relation && typeof relation === 'object' ? [relation as Row] : [];
}

function dataRows(result: { data: unknown; error: unknown }): Row[] {
  if (result.error || !Array.isArray(result.data)) return [];
  return result.data as Row[];
}

function animalLabel(row: Row | undefined) {
  if (!row) return 'Animal';
  return value(row, 'name') || value(row, 'ear_tag') || 'Animal';
}

function href(locale: Locale, path: string, farmId: string, suffix = '') {
  return `${localizePath(locale, path)}?farm=${encodeURIComponent(farmId)}${suffix}`;
}

function createEntry(input: {
  id: string;
  farmId: string;
  source: CuadernoEntrySource;
  category: CuadernoEntryCategory;
  occurredAt: string | null;
  title: string;
  description: string;
  icon: string;
  status?: string | null;
  entityId?: string | null;
  pastureId?: string | null;
  pastureName?: string | null;
  href?: string | null;
  evidenceCount?: number;
  evidenceAssets?: CuadernoEntry['evidenceAssets'];
}): CuadernoEntry | null {
  if (!input.occurredAt) return null;
  return {
    id: input.id,
    farmId: input.farmId,
    pastureId: input.pastureId ?? null,
    pastureName: input.pastureName ?? null,
    source: input.source,
    category: input.category,
    occurredAt: input.occurredAt,
    title: input.title,
    description: input.description,
    icon: input.icon,
    status: input.status ?? null,
    entityId: input.entityId ?? null,
    href: input.href ?? null,
    evidenceCount: input.evidenceCount,
    evidenceAssets: input.evidenceAssets,
  };
}

export async function getCuadernoEntriesForFarm(
  farmId: string,
  locale: Locale = 'es',
  options: CuadernoOptions = {},
  customClient?: SupabaseClient,
): Promise<CuadernoEntry[]> {
  const supabase = customClient ?? await createClient();
  const labels = copy[locale];
  const since = options.since ?? new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
  const perSourceLimit = options.limit ? Math.min(40, Math.max(options.limit * 2, 16)) : 40;
  const dairyLimit = options.limit ? Math.min(80, Math.max(options.limit * 2, 24)) : 80;
  const pastureOnly = Boolean(options.pastureId);
  const emptyResult: QueryResult = { data: [], error: null };

  let fieldActivitiesQuery = supabase
    .from('field_activities')
    .select('id,operational_unit_id,pasture_id,activity_type,sector_id,lot_id,incident_category,priority,due_date,planned_date,completed_date,status,provider,notes,created_at,operational_units(name),pastures(name)')
    .eq('farm_id', farmId)
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(perSourceLimit);

  let grazingOccupationsQuery = supabase
    .from('grazing_occupations')
    .select('id,operational_unit_id,pasture_id,sector_id,lot_id,occupation_kind,started_at,ended_at,status,notes,created_at,lots(name),pastures(name),pasture_sectors(name),operational_units(name)')
    .eq('farm_id', farmId)
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(perSourceLimit);

  let rotationsQuery = supabase
    .from('pasture_rotations')
    .select('id,pasture_id,lot_id,start_date,end_date,notes,created_at,pastures(name),lots(name)')
    .eq('farm_id', farmId)
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(perSourceLimit);

  if (options.pastureId) {
    fieldActivitiesQuery = fieldActivitiesQuery.eq('pasture_id', options.pastureId);
    grazingOccupationsQuery = grazingOccupationsQuery.eq('pasture_id', options.pastureId);
    rotationsQuery = rotationsQuery.eq('pasture_id', options.pastureId);
  }

  const [
    documents,
    transactions,
    animals,
    animalEvents,
    animalNotes,
    lotMemberships,
    treatments,
    heatDetections,
    breedingEvents,
    pregnancyChecks,
    births,
    weights,
    feedMovements,
    feedRecords,
    dairyEntries,
    fieldActivities,
    fieldTasks,
    grazingOccupations,
    rotations,
    calendarEvents,
  ] = await Promise.all([
    pastureOnly ? Promise.resolve(emptyResult) : supabase.from('documents').select('id,title,document_type,status,created_at').eq('farm_id', farmId).is('deleted_at', null).gte('created_at', since).order('created_at', { ascending: false }).limit(perSourceLimit),
    pastureOnly ? Promise.resolve(emptyResult) : supabase.from('transactions').select('id,description,type,total_amount,status,date,created_at').eq('farm_id', farmId).gte('created_at', since).order('created_at', { ascending: false }).limit(perSourceLimit),
    pastureOnly ? Promise.resolve(emptyResult) : supabase.from('animals').select('id,name,ear_tag,status,created_at').eq('farm_id', farmId).is('deleted_at', null).gte('created_at', since).order('created_at', { ascending: false }).limit(perSourceLimit),
    pastureOnly ? Promise.resolve(emptyResult) : supabase.from('animal_events').select('id,animal_id,type,event_date,notes,created_at,animals(name,ear_tag)').eq('farm_id', farmId).gte('created_at', since).order('created_at', { ascending: false }).limit(perSourceLimit),
    pastureOnly ? Promise.resolve(emptyResult) : supabase.from('animal_note_versions').select('id,animal_id,note,source,created_at,animals(name,ear_tag)').eq('farm_id', farmId).gte('created_at', since).order('created_at', { ascending: false }).limit(perSourceLimit),
    pastureOnly ? Promise.resolve(emptyResult) : supabase.from('animal_lot_memberships').select('id,animal_id,lot_id,joined_at,left_at,created_at,animals(name,ear_tag),lots(name)').eq('farm_id', farmId).gte('created_at', since).order('created_at', { ascending: false }).limit(perSourceLimit),
    pastureOnly ? Promise.resolve(emptyResult) : supabase.from('treatments').select('id,animal_id,description,status,treatment_date,withdrawal_end_date,created_at,medications(name),animals(name,ear_tag)').eq('farm_id', farmId).gte('created_at', since).order('created_at', { ascending: false }).limit(perSourceLimit),
    pastureOnly ? Promise.resolve(emptyResult) : supabase.from('heat_detections').select('id,animal_id,detection_date,intensity,notes,created_at,animals(name,ear_tag)').eq('farm_id', farmId).gte('created_at', since).order('created_at', { ascending: false }).limit(perSourceLimit),
    pastureOnly ? Promise.resolve(emptyResult) : supabase.from('breeding_events').select('id,female_id,event_date,status,expected_birth_date,notes,created_at,animals!breeding_events_female_farm_fk(name,ear_tag)').eq('farm_id', farmId).gte('created_at', since).order('created_at', { ascending: false }).limit(perSourceLimit),
    pastureOnly ? Promise.resolve(emptyResult) : supabase.from('pregnancy_checks').select('id,animal_id,check_date,result,notes,created_at,animals(name,ear_tag)').eq('farm_id', farmId).gte('created_at', since).order('created_at', { ascending: false }).limit(perSourceLimit),
    pastureOnly ? Promise.resolve(emptyResult) : supabase.from('births').select('id,mother_id,birth_date,delivery_type,complications,created_at,animals!births_mother_farm_fk(name,ear_tag)').eq('farm_id', farmId).gte('created_at', since).order('created_at', { ascending: false }).limit(perSourceLimit),
    pastureOnly ? Promise.resolve(emptyResult) : supabase.from('weight_records').select('id,animal_id,weight_date,weight_kg,created_at,animals(name,ear_tag)').eq('farm_id', farmId).gte('created_at', since).order('created_at', { ascending: false }).limit(perSourceLimit),
    pastureOnly ? Promise.resolve(emptyResult) : supabase.from('feed_stock_movements').select('id,type,quantity_kg,movement_date,notes,created_at,feed_products(name)').eq('farm_id', farmId).gte('created_at', since).order('created_at', { ascending: false }).limit(perSourceLimit),
    pastureOnly ? Promise.resolve(emptyResult) : supabase.from('animal_feed_records').select('id,animal_id,feed_product_id,record_date,quantity_kg,option_code,notes,created_at,animals(name,ear_tag),feed_products(name)').eq('farm_id', farmId).gte('created_at', since).order('created_at', { ascending: false }).limit(perSourceLimit),
    pastureOnly ? Promise.resolve(emptyResult) : supabase.from('dairy_cuaderno_entries').select('id,occurred_at,activity_type,animal_id,tank_id,quantity_liters,description,source_record_type,source_record_id,status,created_at').eq('farm_id', farmId).gte('occurred_at', since).order('occurred_at', { ascending: false }).limit(dairyLimit),
    fieldActivitiesQuery,
    supabase.from('alerts').select('id,title,description,due_date,priority,reference_id,created_at').eq('farm_id', farmId).eq('type', 'custom').eq('reference_type', 'field_activity').is('resolved_at', null).gte('created_at', since).order('due_date', { ascending: true, nullsFirst: false }).limit(perSourceLimit),
    grazingOccupationsQuery,
    rotationsQuery,
    pastureOnly ? Promise.resolve(emptyResult) : supabase.from('custom_calendar_events').select('id,title,description,event_date,event_time,created_at').eq('farm_id', farmId).gte('created_at', since).order('created_at', { ascending: false }).limit(perSourceLimit),
  ]);

  const fieldActivityIds = dataRows(fieldActivities)
    .map((row) => value(row, 'id'))
    .filter((id): id is string => Boolean(id));
  const fieldActivityEvidence: QueryResult = fieldActivityIds.length > 0
    ? await supabase
        .from('field_activity_evidence')
        .select('field_activity_id,evidence_assets(id,original_filename,mime_type,size_bytes)')
        .eq('farm_id', farmId)
        .in('field_activity_id', fieldActivityIds)
    : emptyResult;

  const entries: CuadernoEntry[] = [];
  const push = (entry: CuadernoEntry | null) => { if (entry) entries.push(entry); };
  const animalRows = dataRows(animals);
  const evidenceCounts = new Map<string, number>();
  const evidenceAssets = new Map<string, NonNullable<CuadernoEntry['evidenceAssets']>>();
  for (const row of dataRows(fieldActivityEvidence)) {
    const activityId = value(row, 'field_activity_id');
    if (!activityId) continue;
    const asset = relationRows(row, 'evidence_assets')[0];
    if (!asset) continue;
    evidenceCounts.set(activityId, (evidenceCounts.get(activityId) ?? 0) + 1);
    const assetList = evidenceAssets.get(activityId) ?? [];
    assetList.push({
      id: value(asset, 'id') ?? '',
      originalFilename: value(asset, 'original_filename') ?? 'evidencia',
      mimeType: value(asset, 'mime_type'),
      sizeBytes: asset.size_bytes == null ? null : Number(asset.size_bytes),
    });
    evidenceAssets.set(activityId, assetList);
  }

  for (const row of animalRows) {
    const animalId = value(row, 'id');
    if (!animalId) continue;
    push(createEntry({ id: animalId, farmId, source: 'animal', category: 'animals', occurredAt: value(row, 'created_at'), title: animalLabel(row), description: labels.animalCreated, icon: '🐄', status: value(row, 'status'), entityId: animalId, href: href(locale, '/dashboard/animals', farmId, `&animalId=${encodeURIComponent(animalId)}`) }));
  }

  for (const row of dataRows(documents)) {
    const id = value(row, 'id');
    if (!id) continue;
    const type = value(row, 'document_type') ?? 'unknown';
    const documentType = labels.documentTypes[type as keyof typeof labels.documentTypes] ?? labels.document;
    push(createEntry({ id, farmId, source: 'document', category: 'documents', occurredAt: value(row, 'created_at'), title: value(row, 'title') ?? labels.document, description: documentType, icon: '📄', status: value(row, 'status'), entityId: id, href: href(locale, '/dashboard/tools', farmId, '#documents') }));
  }

  for (const row of dataRows(transactions)) {
    const id = value(row, 'id');
    if (!id) continue;
    const type = value(row, 'type') === 'income' ? labels.income : labels.expense;
    const amount = value(row, 'total_amount');
    push(createEntry({ id, farmId, source: 'transaction', category: 'economy', occurredAt: value(row, 'created_at'), title: value(row, 'description') ?? type, description: `${type}${amount ? ` · ${amount} €` : ''}`, icon: value(row, 'type') === 'income' ? '💰' : '💸', status: value(row, 'status'), entityId: id, href: href(locale, '/dashboard/economy', farmId, `#transaction-${id}`) }));
  }

  for (const row of dataRows(animalEvents)) {
    const id = value(row, 'id');
    const animalId = value(row, 'animal_id');
    if (!id) continue;
    const type = value(row, 'type') ?? 'note';
    const animal = Array.isArray(row.animals) ? row.animals[0] as Row | undefined : row.animals as Row | undefined;
    push(createEntry({ id, farmId, source: 'animal_event', category: 'animals', occurredAt: value(row, 'event_date') ?? value(row, 'created_at'), title: animalLabel(animal), description: value(row, 'notes') || labels.animalEventTypes[type as keyof typeof labels.animalEventTypes] || labels.animalEvent, icon: '🐄', status: 'confirmed', entityId: animalId, href: animalId ? href(locale, '/dashboard/animals', farmId, `&animalId=${encodeURIComponent(animalId)}`) : null }));
  }

  for (const row of dataRows(animalNotes)) {
    const id = value(row, 'id');
    const animalId = value(row, 'animal_id');
    if (!id) continue;
    const animal = Array.isArray(row.animals) ? row.animals[0] as Row | undefined : row.animals as Row | undefined;
    const note = value(row, 'note');
    push(createEntry({ id, farmId, source: 'animal_note', category: 'animals', occurredAt: value(row, 'created_at'), title: animalLabel(animal), description: note || labels.animalNote, icon: '📝', status: 'confirmed', entityId: animalId, href: animalId ? href(locale, '/dashboard/animals', farmId, `&animalId=${encodeURIComponent(animalId)}`) : null }));
  }

  for (const row of dataRows(lotMemberships)) {
    const id = value(row, 'id');
    const animalId = value(row, 'animal_id');
    if (!id) continue;
    const animal = Array.isArray(row.animals) ? row.animals[0] as Row | undefined : row.animals as Row | undefined;
    const lot = relationName(row, 'lots');
    const leftAt = value(row, 'left_at');
    push(createEntry({ id, farmId, source: 'lot_membership', category: 'animals', occurredAt: leftAt ?? value(row, 'joined_at') ?? value(row, 'created_at'), title: animalLabel(animal), description: `${leftAt ? labels.lotExit : labels.lotEntry}${lot ? ` · ${lot}` : ''}`, icon: '↔️', status: leftAt ? 'completed' : 'active', entityId: animalId, href: animalId ? href(locale, '/dashboard/animals', farmId, `&animalId=${encodeURIComponent(animalId)}`) : null }));
  }

  for (const row of dataRows(treatments)) {
    const id = value(row, 'id');
    const animalId = value(row, 'animal_id');
    if (!id) continue;
    const animal = Array.isArray(row.animals) ? row.animals[0] as Row | undefined : row.animals as Row | undefined;
    const medication = relationName(row, 'medications');
    const title = animalLabel(animal);
    const detail = [labels.treatment, medication, value(row, 'description')].filter(Boolean).join(' · ');
    push(createEntry({ id, farmId, source: 'treatment', category: 'health', occurredAt: value(row, 'treatment_date') ?? value(row, 'created_at'), title, description: detail, icon: '💉', status: value(row, 'status'), entityId: animalId, href: animalId ? href(locale, '/dashboard/animals', farmId, `&animalId=${encodeURIComponent(animalId)}&tab=health`) : null }));
  }

  for (const row of dataRows(heatDetections)) {
    const id = value(row, 'id');
    const animalId = value(row, 'animal_id');
    if (!id) continue;
    const animal = Array.isArray(row.animals) ? row.animals[0] as Row | undefined : row.animals as Row | undefined;
    push(createEntry({ id, farmId, source: 'heat', category: 'reproduction', occurredAt: value(row, 'detection_date') ?? value(row, 'created_at'), title: animalLabel(animal), description: labels.heat, icon: '❤️', status: 'confirmed', entityId: animalId, href: animalId ? href(locale, '/dashboard/animals', farmId, `&animalId=${encodeURIComponent(animalId)}&tab=breeding`) : null }));
  }

  for (const row of dataRows(breedingEvents)) {
    const id = value(row, 'id');
    const animalId = value(row, 'female_id');
    if (!id) continue;
    const animal = Array.isArray(row.animals) ? row.animals[0] as Row | undefined : row.animals as Row | undefined;
    const expected = value(row, 'expected_birth_date');
    push(createEntry({ id, farmId, source: 'breeding', category: 'reproduction', occurredAt: value(row, 'event_date') ?? value(row, 'created_at'), title: animalLabel(animal), description: `${labels.breeding}${expected ? ` · ${expected}` : ''}`, icon: '🐂', status: value(row, 'status'), entityId: animalId, href: animalId ? href(locale, '/dashboard/animals', farmId, `&animalId=${encodeURIComponent(animalId)}&tab=breeding`) : null }));
  }

  for (const row of dataRows(pregnancyChecks)) {
    const id = value(row, 'id');
    const animalId = value(row, 'animal_id');
    if (!id) continue;
    const animal = Array.isArray(row.animals) ? row.animals[0] as Row | undefined : row.animals as Row | undefined;
    push(createEntry({ id, farmId, source: 'pregnancy', category: 'reproduction', occurredAt: value(row, 'check_date') ?? value(row, 'created_at'), title: animalLabel(animal), description: `${labels.pregnancy} · ${value(row, 'result') ?? ''}`.replace(/ · $/, ''), icon: '🩺', status: value(row, 'result'), entityId: animalId, href: animalId ? href(locale, '/dashboard/animals', farmId, `&animalId=${encodeURIComponent(animalId)}&tab=breeding`) : null }));
  }

  for (const row of dataRows(births)) {
    const id = value(row, 'id');
    const animalId = value(row, 'mother_id');
    if (!id) continue;
    const animal = Array.isArray(row.animals) ? row.animals[0] as Row | undefined : row.animals as Row | undefined;
    push(createEntry({ id, farmId, source: 'birth', category: 'reproduction', occurredAt: value(row, 'birth_date') ?? value(row, 'created_at'), title: animalLabel(animal), description: labels.birth, icon: '🍼', status: 'confirmed', entityId: animalId, href: animalId ? href(locale, '/dashboard/animals', farmId, `&animalId=${encodeURIComponent(animalId)}&tab=breeding`) : null }));
  }

  for (const row of dataRows(weights)) {
    const id = value(row, 'id');
    const animalId = value(row, 'animal_id');
    if (!id) continue;
    const animal = Array.isArray(row.animals) ? row.animals[0] as Row | undefined : row.animals as Row | undefined;
    const weight = value(row, 'weight_kg');
    push(createEntry({ id, farmId, source: 'weight', category: 'animals', occurredAt: value(row, 'weight_date') ?? value(row, 'created_at'), title: animalLabel(animal), description: `${labels.weight}${weight ? ` · ${weight} kg` : ''}`, icon: '⚖️', status: 'confirmed', entityId: animalId, href: animalId ? href(locale, '/dashboard/animals', farmId, `&animalId=${encodeURIComponent(animalId)}&tab=weight`) : null }));
  }

  for (const row of dataRows(feedMovements)) {
    const id = value(row, 'id');
    if (!id) continue;
    const type = value(row, 'type');
    const movement = type === 'in' ? labels.feedIn : type === 'out' ? labels.feedOut : labels.feedAdjustment;
    const quantity = value(row, 'quantity_kg');
    const product = relationName(row, 'feed_products') ?? 'Pienso';
    push(createEntry({ id, farmId, source: 'feed', category: 'feeding', occurredAt: value(row, 'movement_date') ?? value(row, 'created_at'), title: product, description: `${movement}${quantity ? ` · ${quantity} kg` : ''}`, icon: '🌾', status: 'confirmed', entityId: id, href: href(locale, '/dashboard/tools', farmId, '#feed') }));
  }

  for (const row of dataRows(feedRecords)) {
    const id = value(row, 'id');
    const animalId = value(row, 'animal_id');
    if (!id) continue;
    const animal = Array.isArray(row.animals) ? row.animals[0] as Row | undefined : row.animals as Row | undefined;
    const product = relationName(row, 'feed_products');
    const quantity = value(row, 'quantity_kg');
    const option = value(row, 'option_code');
    const details = [labels.feedRecord, product, quantity ? `${quantity} kg` : option].filter(Boolean).join(' · ');
    push(createEntry({ id, farmId, source: 'feed_record', category: 'feeding', occurredAt: value(row, 'record_date') ?? value(row, 'created_at'), title: animalLabel(animal), description: value(row, 'notes') || details, icon: '🥣', status: 'confirmed', entityId: animalId, href: animalId ? href(locale, '/dashboard/animals', farmId, `&animalId=${encodeURIComponent(animalId)}&tab=feed`) : null }));
  }

  for (const row of dataRows(dairyEntries)) {
    const id = value(row, 'id');
    if (!id) continue;
    const type = value(row, 'activity_type') ?? 'other';
    const title = labels.dairyActivityTypes[type as keyof typeof labels.dairyActivityTypes] ?? labels.dairyActivity;
    const quantity = value(row, 'quantity_liters');
    const description = [value(row, 'description') || title, quantity ? `${quantity} l` : null].filter(Boolean).join(' · ');
    const target = ['pickup', 'processing'].includes(type) ? '/dashboard/economy' : '/dashboard/animals';
    push(createEntry({ id, farmId, source: 'dairy', category: 'dairy', occurredAt: value(row, 'occurred_at') ?? value(row, 'created_at'), title, description, icon: type === 'processing' ? '🧀' : '🥛', status: value(row, 'status'), entityId: value(row, 'source_record_id') ?? id, href: href(locale, target, farmId) }));
  }

  for (const row of dataRows(fieldActivities)) {
    const id = value(row, 'id');
    if (!id) continue;
    const type = value(row, 'activity_type') ?? 'other';
    const unit = relationName(row, 'operational_units');
    const pastureId = value(row, 'pasture_id');
    const pastureName = relationName(row, 'pastures');
    const label = labels.fieldActivityTypes[type as keyof typeof labels.fieldActivityTypes] ?? labels.fieldActivity;
    const notes = value(row, 'notes');
    push(createEntry({ id, farmId, source: 'field_activity', category: 'field', occurredAt: value(row, 'completed_date') ?? value(row, 'planned_date') ?? value(row, 'created_at'), title: pastureName ?? unit ?? labels.fieldActivity, description: notes ? `${label} · ${notes}` : label, icon: type === 'incident' ? '⚠️' : type === 'note' ? '📝' : '🛠️', status: value(row, 'status'), entityId: id, pastureId, pastureName, evidenceCount: evidenceCounts.get(id) ?? 0, evidenceAssets: evidenceAssets.get(id), href: href(locale, '/dashboard/pastures', farmId, '#pasture-activity') }));
  }

  const fieldActivityPastures = new Map(
    dataRows(fieldActivities)
      .map((row) => [value(row, 'id'), { pastureId: value(row, 'pasture_id'), pastureName: relationName(row, 'pastures') }] as const)
      .filter(([id]) => Boolean(id)),
  );

  for (const row of dataRows(fieldTasks)) {
    const id = value(row, 'id');
    if (!id) continue;
    const dueDate = value(row, 'due_date');
    const description = [value(row, 'description'), dueDate ? `· ${dueDate}` : null].filter(Boolean).join(' ');
    const activityContext = fieldActivityPastures.get(value(row, 'reference_id'));
    push(createEntry({ id, farmId, source: 'field_task', category: 'field', occurredAt: dueDate ?? value(row, 'created_at'), title: value(row, 'title') ?? labels.task, description: description || labels.task, icon: '✅', status: 'pending', entityId: id, pastureId: activityContext?.pastureId, pastureName: activityContext?.pastureName, href: href(locale, '/dashboard/pastures', farmId, '#pasture-activity') }));
  }

  for (const row of dataRows(grazingOccupations)) {
    const id = value(row, 'id');
    if (!id) continue;
    const kind = value(row, 'occupation_kind');
    const description = kind === 'rest' ? labels.rest : kind === 'closure' ? labels.closure : labels.grazing;
    const pastureId = value(row, 'pasture_id');
    const pastureName = relationName(row, 'pastures');
    const place = [pastureName, relationName(row, 'operational_units'), relationName(row, 'pasture_sectors'), relationName(row, 'lots')].filter(Boolean).join(' · ');
    push(createEntry({ id, farmId, source: 'grazing_occupation', category: 'field', occurredAt: value(row, 'started_at') ?? value(row, 'created_at'), title: place || labels.grazing, description, icon: '🌱', status: value(row, 'status'), entityId: id, pastureId, pastureName, href: href(locale, '/dashboard/pastures', farmId, '#parcel-actions') }));
  }

  for (const row of dataRows(rotations)) {
    const id = value(row, 'id');
    if (!id) continue;
    const pasture = relationName(row, 'pastures') ?? 'Parcela';
    const lot = relationName(row, 'lots');
    const pastureId = value(row, 'pasture_id');
    push(createEntry({ id, farmId, source: 'pasture_rotation', category: 'field', occurredAt: value(row, 'start_date') ?? value(row, 'created_at'), title: pasture, description: `${labels.rotation}${lot ? ` · ${lot}` : ''}`, icon: '🔄', status: value(row, 'end_date') ? 'completed' : 'active', entityId: id, pastureId, pastureName: pasture, href: href(locale, '/dashboard/pastures', farmId) }));
  }

  for (const row of dataRows(calendarEvents)) {
    const id = value(row, 'id');
    if (!id) continue;
    push(createEntry({ id, farmId, source: 'calendar', category: 'planning', occurredAt: value(row, 'event_date') ?? value(row, 'created_at'), title: value(row, 'title') ?? labels.calendar, description: value(row, 'description') ?? labels.calendar, icon: '📅', status: 'planned', entityId: id, href: href(locale, '/dashboard/calendar', farmId) }));
  }

  return buildCuadernoTimeline(
    options.pastureId ? entries.filter((entry) => entry.pastureId === options.pastureId) : entries,
    { farmId, since, limit: options.limit },
  );
}
