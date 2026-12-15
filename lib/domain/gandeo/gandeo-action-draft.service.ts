import 'server-only';

import { createAnimalForFarm, createAnimalNoteForFarm, getAnimalsForFarm, moveAnimalsToLot, updateAnimalProfileFieldsForFarm } from '@/lib/domain/animals/animal.service';
import { setAnimalParentForFarm } from '@/lib/domain/animals/animal-parent.service';
import { assertCurrentUserCanEditFarmData } from '@/lib/domain/farms/farm.service';
import { createContactForFarm, getContactsForFarm, updateContactForFarm } from '@/lib/domain/contacts/contact.service';
import { createTreatment, getMedicationsForFarm } from '@/lib/domain/health/health.service';
import { createFeedMovementForFarm, createFeedProductForFarm, getFeedProductsForFarm } from '@/lib/domain/feed/feed.service';
import { assignFeedPlanToAnimalForFarm, assignFeedPlanToLotForFarm, createAnimalFeedRecordForFarm, createFeedPlanForFarm, createFeedPlanLineForFarm, getFeedPlansForFarm } from '@/lib/domain/feed/feed-plan.service';
import { createLotForFarm, getLotsForFarm } from '@/lib/domain/lots/lot.service';
import { createCuadernoActivityForFarm, createGrazingOccupationForFarm, getOperationalUnitPastureLinksForFarm, getOperationalUnitsForFarm, getPastureSectorsForFarm } from '@/lib/domain/operations/operations.service';
import { createPastureForFarm, getPasturesForFarm, updatePastureStatusForFarm } from '@/lib/domain/pastures/pasture.service';
import { createGandeoTransactionDraftForFarm } from '@/lib/domain/transactions/transaction.service';
import { getDocumentsForFarm, updateDocumentMetadata } from '@/lib/domain/documents/document.service';
import { createBirth, createBreedingEvent, createHeatDetection, createPregnancyCheck } from '@/lib/domain/reproduction/reproduction.service';
import { createGestationEventForFarm } from '@/lib/domain/reproduction/gestation-event.service';
import { createWeightRecord } from '@/lib/domain/weight/weight.service';
import {
  gandeoBotActionDraftSchema,
  isValidGandeoRecordDate,
  normalizeGandeoAnimalReference,
  type GandeoBotActionDraft,
  type GandeoBotActionDraftDisplay,
} from '@/lib/ai/gandeo-bot-actions';

function getTodayInMadrid() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function addDaysToIsoDate(value: string, days: number) {
  const date = new Date(`${value}T12:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function getAnimalLabel(animal: Awaited<ReturnType<typeof getAnimalsForFarm>>[number]) {
  const identity = animal.name?.trim() || animal.earTag?.trim() || 'Animal';
  return animal.earTag ? `${identity} · ${animal.earTag}` : `${identity} · crotal pendiente`;
}

async function resolveAnimalReference(
  farmId: string,
  reference: string,
  expectedSex?: 'female' | 'male',
) {
  const animals = await getAnimalsForFarm(farmId);
  const normalizedReference = normalizeGandeoAnimalReference(reference);
  const exactTagMatches = animals.filter((animal) => (
    animal.earTag && normalizeGandeoAnimalReference(animal.earTag) === normalizedReference
  ));
  const matches = exactTagMatches.length > 0
    ? exactTagMatches
    : animals.filter((animal) => (
      animal.name && normalizeGandeoAnimalReference(animal.name) === normalizedReference
    ));

  if (matches.length === 0) throw new Error('gandeo_action_animal_not_found');
  if (matches.length > 1) throw new Error('gandeo_action_animal_ambiguous');
  const animal = matches[0];
  if (expectedSex && animal.sex !== expectedSex) {
    throw new Error('gandeo_action_animal_sex_mismatch');
  }

  return { animal, label: getAnimalLabel(animal) };
}

async function resolveMedicationReference(farmId: string, reference: string) {
  const normalizedReference = normalizeGandeoAnimalReference(reference);
  const matches = (await getMedicationsForFarm(farmId)).filter((medication) => (
    normalizeGandeoAnimalReference(medication.name) === normalizedReference
  ));
  if (matches.length === 0) throw new Error('gandeo_action_medication_not_found');
  if (matches.length > 1) throw new Error('gandeo_action_medication_ambiguous');
  return matches[0];
}

async function resolveLotReference(farmId: string, reference: string) {
  const normalizedReference = normalizeGandeoAnimalReference(reference);
  const matches = (await getLotsForFarm(farmId)).filter((lot) => (
    lot.status === 'active' && normalizeGandeoAnimalReference(lot.name) === normalizedReference
  ));
  if (matches.length === 0) throw new Error('gandeo_action_lot_not_found');
  if (matches.length > 1) throw new Error('gandeo_action_lot_ambiguous');
  return matches[0];
}

async function resolveFeedProductReference(farmId: string, reference: string) {
  const normalizedReference = normalizeGandeoAnimalReference(reference);
  const matches = (await getFeedProductsForFarm(farmId)).filter((product) => (
    normalizeGandeoAnimalReference(product.name) === normalizedReference
  ));
  if (matches.length === 0) throw new Error('gandeo_action_feed_product_not_found');
  if (matches.length > 1) throw new Error('gandeo_action_feed_product_ambiguous');
  return matches[0];
}

async function resolveNamedReference<T extends { name: string }>(
  items: T[],
  reference: string,
  kind: 'unit' | 'pasture' | 'sector' | 'feed_plan',
) {
  const normalizedReference = normalizeGandeoAnimalReference(reference);
  const matches = items.filter((item) => normalizeGandeoAnimalReference(item.name) === normalizedReference);
  if (matches.length === 0) throw new Error(`gandeo_action_${kind}_not_found`);
  if (matches.length > 1) throw new Error(`gandeo_action_${kind}_ambiguous`);
  return matches[0];
}

async function resolveContactReference(farmId: string, reference: string) {
  const contacts = await getContactsForFarm(farmId);
  const normalizedReference = normalizeGandeoAnimalReference(reference);
  const matches = contacts.filter((contact) => contact.id === reference || normalizeGandeoAnimalReference(contact.name) === normalizedReference);
  if (matches.length === 0) throw new Error('gandeo_action_contact_not_found');
  if (matches.length > 1) throw new Error('gandeo_action_contact_ambiguous');
  return matches[0];
}

async function resolveDocumentReference(farmId: string, reference: string) {
  const documents = await getDocumentsForFarm(farmId);
  const normalizedReference = normalizeGandeoAnimalReference(reference);
  const matches = documents.filter((document) => document.id === reference || normalizeGandeoAnimalReference(document.title) === normalizedReference);
  if (matches.length === 0) throw new Error('gandeo_action_document_not_found');
  if (matches.length > 1) throw new Error('gandeo_action_document_ambiguous');
  return matches[0];
}

async function resolveGrazingReferences(farmId: string, draft: Extract<GandeoBotActionDraft, { type: 'grazing_occupation' }>) {
  const pasture = await resolveNamedReference(await getPasturesForFarm(farmId), draft.pastureReference, 'pasture');
  const lot = await resolveLotReference(farmId, draft.lotReference);
  const units = await getOperationalUnitsForFarm(farmId);
  const linkedUnits = (await getOperationalUnitPastureLinksForFarm(farmId)).filter((link) => link.pastureId === pasture.id);
  const unit = draft.operationalUnitReference
    ? await resolveNamedReference(units, draft.operationalUnitReference, 'unit')
    : linkedUnits.length === 1 ? units.find((item) => item.id === linkedUnits[0].operationalUnitId) : null;
  if (!unit) throw new Error(linkedUnits.length > 1 ? 'gandeo_action_unit_ambiguous' : 'gandeo_action_unit_not_found');
  const sector = draft.sectorReference
    ? await resolveNamedReference((await getPastureSectorsForFarm(farmId)).filter((item) => item.operationalUnitId === unit.id), draft.sectorReference, 'sector')
    : null;
  return { pasture, lot, unit, sector };
}

export async function validateAndResolveGandeoActionDraft(
  farmId: string,
  input: unknown,
): Promise<GandeoBotActionDraftDisplay> {
  const parsed = gandeoBotActionDraftSchema.safeParse(input);
  if (!parsed.success) throw new Error('gandeo_action_draft_invalid');
  let draft = parsed.data as GandeoBotActionDraft;
  if (draft.type === 'breeding' && !draft.expectedBirthDate) {
    draft = { ...draft, expectedBirthDate: addDaysToIsoDate(draft.eventDate, 283) };
  }
  const today = getTodayInMadrid();
  let datesToValidate: string[] = [];
  switch (draft.type) {
    case 'grazing_occupation': datesToValidate = [draft.startedAt]; break;
    case 'birth': datesToValidate = [draft.birthDate]; break;
    case 'weight': datesToValidate = [draft.weightDate]; break;
    case 'animal_note': datesToValidate = [draft.eventDate]; break;
    case 'animal_create': datesToValidate = [draft.birthDate, draft.entryDate].filter((value): value is string => Boolean(value)); break;
    case 'treatment': break;
    case 'lot_move': datesToValidate = draft.joinedAt ? [draft.joinedAt] : []; break;
    case 'feed_movement': datesToValidate = [draft.movementDate]; break;
    case 'heat_detection': datesToValidate = [draft.detectionDate]; break;
    case 'breeding': datesToValidate = [draft.eventDate]; break;
    case 'pregnancy_check': datesToValidate = [draft.checkDate]; break;
    case 'gestation_event': datesToValidate = [draft.eventDate]; break;
    case 'field_activity': datesToValidate = [draft.activityDate]; break;
    case 'pasture_status': break;
    case 'transaction_draft': datesToValidate = [draft.transactionDate]; break;
    case 'lot_create': case 'pasture_create': case 'feed_product_create': break;
    case 'contact_create': case 'contact_update': break;
    case 'document_update':
      if (draft.fields.documentDate && !isValidGandeoRecordDate(draft.fields.documentDate, '9999-12-31')) throw new Error('gandeo_action_date_invalid');
      break;
    case 'animal_feed_record': datesToValidate = [draft.recordDate]; break;
    case 'feed_plan_assign': break;
    case 'animal_parent_update': case 'feed_plan_create': case 'feed_plan_line_add': break;
    case 'animal_update': datesToValidate = [draft.fields.birthDate, draft.fields.entryDate, draft.fields.ixpDate].filter((value): value is string => Boolean(value)); break;
  }

  if (datesToValidate.some((date) => !isValidGandeoRecordDate(date, today))) {
    throw new Error('gandeo_action_date_invalid');
  }
  if (draft.type === 'animal_update' && draft.fields.exitDate && !isValidGandeoRecordDate(draft.fields.exitDate, '9999-12-31')) {
    throw new Error('gandeo_action_date_invalid');
  }
  if (draft.type === 'treatment' && !isValidGandeoRecordDate(draft.treatmentDate, '9999-12-31')) {
    throw new Error('gandeo_action_date_invalid');
  }
  if ((draft.type === 'breeding' || draft.type === 'pregnancy_check') && draft.expectedBirthDate && !isValidGandeoRecordDate(draft.expectedBirthDate, '9999-12-31')) {
    throw new Error('gandeo_action_date_invalid');
  }
  if (draft.type === 'field_activity' && draft.dueDate && (!isValidGandeoRecordDate(draft.dueDate, '9999-12-31') || draft.dueDate < draft.activityDate)) {
    throw new Error('gandeo_action_date_range_invalid');
  }
  if (draft.type === 'feed_plan_assign') {
    if (!isValidGandeoRecordDate(draft.startDate, '9999-12-31') || (draft.endDate && !isValidGandeoRecordDate(draft.endDate, '9999-12-31')) || (draft.endDate && draft.endDate < draft.startDate)) {
      throw new Error('gandeo_action_date_range_invalid');
    }
  }

  if (draft.type === 'birth') {
    const mother = await resolveAnimalReference(farmId, draft.motherReference, 'female');
    let sireLabel: string;
    if (draft.sire.kind === 'animal') {
      const sire = await resolveAnimalReference(farmId, draft.sire.reference, 'male');
      sireLabel = sire.label;
    } else if (draft.sire.kind === 'external') {
      sireLabel = draft.sire.name;
    } else {
      sireLabel = 'Desconocido';
    }
    return { draft, resolved: { motherLabel: mother.label, sireLabel } };
  }

  if (draft.type === 'animal_create') {
    if (draft.birthDate && draft.entryDate && draft.entryDate < draft.birthDate) {
      throw new Error('gandeo_action_date_range_invalid');
    }
    const mother = draft.motherEarTag ? await resolveAnimalReference(farmId, draft.motherEarTag, 'female') : null;
    if (mother && !mother.animal.earTag) throw new Error('gandeo_action_parent_requires_tag');
    return { draft, resolved: { motherLabel: mother?.label } };
  }

  if (draft.type === 'feed_movement') {
    const product = await resolveFeedProductReference(farmId, draft.productReference);
    return { draft, resolved: { productLabel: product.name } };
  }
  if (draft.type === 'grazing_occupation') {
    const { pasture, lot, unit, sector } = await resolveGrazingReferences(farmId, draft);
    return { draft, resolved: { pastureLabel: pasture.name, lotLabel: lot.name, unitLabel: unit.name, sectorLabel: sector?.name } };
  }
  if (draft.type === 'pasture_status') {
    const pasture = await resolveNamedReference(await getPasturesForFarm(farmId), draft.pastureReference, 'pasture');
    return { draft, resolved: { pastureLabel: pasture.name } };
  }
  if (draft.type === 'field_activity') {
    const [units, pastures, sectors] = await Promise.all([
      getOperationalUnitsForFarm(farmId),
      getPasturesForFarm(farmId),
      getPastureSectorsForFarm(farmId),
    ]);
    const unit = await resolveNamedReference(units, draft.operationalUnitReference, 'unit');
    const pasture = draft.pastureReference ? await resolveNamedReference(pastures, draft.pastureReference, 'pasture') : null;
    const lot = draft.lotReference ? await resolveLotReference(farmId, draft.lotReference) : null;
    const sector = draft.sectorReference
      ? await resolveNamedReference(sectors.filter((item) => item.operationalUnitId === unit.id), draft.sectorReference, 'sector')
      : null;
    return { draft, resolved: { unitLabel: unit.name, pastureLabel: pasture?.name, lotLabel: lot?.name, sectorLabel: sector?.name } };
  }
  if (draft.type === 'transaction_draft') return { draft, resolved: {} };
  if (draft.type === 'lot_create' || draft.type === 'pasture_create' || draft.type === 'feed_product_create') return { draft, resolved: {} };
  if (draft.type === 'contact_create') return { draft, resolved: {} };
  if (draft.type === 'contact_update') {
    const contact = await resolveContactReference(farmId, draft.contactReference);
    return { draft, resolved: { contactLabel: contact.name } };
  }
  if (draft.type === 'document_update') {
    const document = await resolveDocumentReference(farmId, draft.documentReference);
    return { draft, resolved: { documentLabel: document.title } };
  }
  if (draft.type === 'animal_parent_update') {
    const child = await resolveAnimalReference(farmId, draft.animalReference);
    const parent = draft.parentReference
      ? await resolveAnimalReference(farmId, draft.parentReference, draft.relationship === 'mother' ? 'female' : 'male')
      : null;
    return { draft, resolved: { animalLabel: child.label, parentLabel: parent?.label } };
  }
  if (draft.type === 'feed_plan_create') return { draft, resolved: {} };
  if (draft.type === 'feed_plan_line_add') {
    const [plan, product] = await Promise.all([
      resolveNamedReference(await getFeedPlansForFarm(farmId), draft.planReference, 'feed_plan'),
      resolveFeedProductReference(farmId, draft.productReference),
    ]);
    return { draft, resolved: { feedPlanLabel: plan.name, productLabel: product.name } };
  }
  if (draft.type === 'feed_plan_assign') {
    const plan = await resolveNamedReference(await getFeedPlansForFarm(farmId), draft.planReference, 'feed_plan');
    if (draft.target.kind === 'animal') {
      const target = await resolveAnimalReference(farmId, draft.target.reference);
      return { draft, resolved: { feedPlanLabel: plan.name, animalLabel: target.label } };
    }
    const target = await resolveLotReference(farmId, draft.target.reference);
    return { draft, resolved: { feedPlanLabel: plan.name, lotLabel: target.name } };
  }
  if (draft.type === 'animal_feed_record') {
    const animal = await resolveAnimalReference(farmId, draft.animalReference);
    const product = draft.productReference ? await resolveFeedProductReference(farmId, draft.productReference) : null;
    return { draft, resolved: { animalLabel: animal.label, productLabel: product?.name } };
  }

  if (draft.type === 'breeding') {
    const female = await resolveAnimalReference(farmId, draft.femaleReference, 'female');
    const sire = draft.sire?.kind === 'animal'
      ? await resolveAnimalReference(farmId, draft.sire.reference, 'male')
      : null;
    return {
      draft,
      resolved: { animalLabel: female.label, sireLabel: sire?.label ?? (draft.sire?.kind === 'external' ? draft.sire.name : undefined) },
    };
  }

  const animalReference = draft.animalReference;
  const expectedSex = draft.type === 'heat_detection' || draft.type === 'pregnancy_check'
    ? 'female'
    : undefined;
  const animal = await resolveAnimalReference(farmId, animalReference, expectedSex);
  if (draft.type === 'treatment') {
    const medication = draft.medicationReference
      ? await resolveMedicationReference(farmId, draft.medicationReference)
      : null;
    return {
      draft,
      resolved: { animalLabel: animal.label, medicationLabel: medication?.name },
    };
  }
  if (draft.type === 'lot_move') {
    const lot = await resolveLotReference(farmId, draft.lotReference);
    return { draft, resolved: { animalLabel: animal.label, lotLabel: lot.name } };
  }
  if (draft.type === 'animal_update') {
    const entryDate = draft.fields.entryDate !== undefined ? draft.fields.entryDate : animal.animal.entryDate;
    const exitDate = draft.fields.exitDate !== undefined ? draft.fields.exitDate : animal.animal.exitDate;
    if (entryDate && exitDate && exitDate < entryDate) {
      throw new Error('gandeo_action_date_range_invalid');
    }
    return {
      draft,
      resolved: { animalLabel: animal.label },
    };
  }
  return { draft, resolved: { animalLabel: animal.label } };
}

export async function saveConfirmedGandeoActionDraft(farmId: string, input: unknown) {
  await assertCurrentUserCanEditFarmData(farmId);
  const { draft } = await validateAndResolveGandeoActionDraft(farmId, input);

  if (draft.type === 'grazing_occupation') {
    const { pasture, lot, unit, sector } = await resolveGrazingReferences(farmId, draft);
    await createGrazingOccupationForFarm({ farmId, pastureId: pasture.id, lotId: lot.id, operationalUnitId: unit.id,
      sectorId: sector?.id, startedAt: draft.startedAt, status: 'active', notes: draft.notes });
    return 'grazing_occupation';
  }
  if (draft.type === 'birth') {
    const mother = await resolveAnimalReference(farmId, draft.motherReference, 'female');
    const sire = draft.sire.kind === 'animal'
      ? await resolveAnimalReference(farmId, draft.sire.reference, 'male')
      : null;
    await createBirth(farmId, {
      motherId: mother.animal.id,
      birthDate: draft.birthDate,
      birthTime: draft.birthTime,
      birthPlace: draft.birthPlace,
      deliveryDifficulty: draft.deliveryDifficulty,
      deliveryIntervention: draft.deliveryIntervention,
      veterinarianAttended: draft.veterinarianAttended,
      sireId: sire?.animal.id,
      sireName: draft.sire.kind === 'external' ? draft.sire.name : undefined,
      sireUnknown: draft.sire.kind === 'unknown',
      assistedBy: draft.assistedBy,
      complications: draft.complications,
      notes: draft.notes,
      offspring: draft.calves,
    });
    return 'birth';
  }

  if (draft.type === 'animal_create') {
    const mother = draft.motherEarTag ? await resolveAnimalReference(farmId, draft.motherEarTag, 'female') : null;
    await createAnimalForFarm({
      farmId,
      auditSource: 'gandino',
      earTag: draft.earTag,
      name: draft.name,
      sex: draft.sex,
      breed: draft.breed,
      birthDate: draft.birthDate,
      entryDate: draft.entryDate,
      origin: draft.origin,
      motherEarTag: mother?.animal.earTag,
      notes: draft.notes,
    });
    return 'animal_create';
  }

  if (draft.type === 'feed_movement') {
    const product = await resolveFeedProductReference(farmId, draft.productReference);
    await createFeedMovementForFarm({
      farmId,
      productId: product.id,
      type: draft.movementType,
      quantityKg: String(draft.quantityKg),
      movementDate: draft.movementDate,
      unitCostEur: draft.unitCostEur == null ? undefined : String(draft.unitCostEur),
      notes: draft.notes,
    });
    return 'feed_movement';
  }

  if (draft.type === 'pasture_status') {
    const pasture = await resolveNamedReference(await getPasturesForFarm(farmId), draft.pastureReference, 'pasture');
    await updatePastureStatusForFarm({ farmId, pastureId: pasture.id, pastureStatus: draft.pastureStatus });
    return 'pasture_status';
  }
  if (draft.type === 'field_activity') {
    const units = await getOperationalUnitsForFarm(farmId);
    const unit = await resolveNamedReference(units, draft.operationalUnitReference, 'unit');
    const [pastures, sectors] = await Promise.all([getPasturesForFarm(farmId), getPastureSectorsForFarm(farmId)]);
    const pasture = draft.pastureReference ? await resolveNamedReference(pastures, draft.pastureReference, 'pasture') : null;
    const lot = draft.lotReference ? await resolveLotReference(farmId, draft.lotReference) : null;
    const sector = draft.sectorReference
      ? await resolveNamedReference(sectors.filter((item) => item.operationalUnitId === unit.id), draft.sectorReference, 'sector')
      : null;
    await createCuadernoActivityForFarm({
      farmId,
      operationalUnitId: unit.id,
      activityType: draft.activityType,
      activityDate: draft.activityDate,
      pastureId: pasture?.id,
      sectorId: sector?.id,
      lotId: lot?.id,
      notes: draft.notes,
      incidentCategory: draft.incidentCategory,
      priority: draft.priority,
      dueDate: draft.dueDate,
      createTask: draft.createTask,
      areaHectares: draft.areaHectares == null ? undefined : String(draft.areaHectares),
      isPartial: draft.isPartial,
      cutNumber: draft.cutNumber == null ? undefined : String(draft.cutNumber),
      estimatedYieldKg: draft.estimatedYieldKg == null ? undefined : String(draft.estimatedYieldKg),
      actualYieldKg: draft.actualYieldKg == null ? undefined : String(draft.actualYieldKg),
      destination: draft.destination,
    });
    return 'field_activity';
  }
  if (draft.type === 'transaction_draft') {
    await createGandeoTransactionDraftForFarm({
      farmId,
      type: draft.transactionType,
      date: draft.transactionDate,
      description: draft.description,
      category: draft.category,
      totalAmount: String(draft.totalAmount),
      baseAmount: draft.baseAmount == null ? undefined : String(draft.baseAmount),
      taxAmount: draft.taxAmount == null ? undefined : String(draft.taxAmount),
      taxPercentage: draft.taxPercentage,
      notes: draft.notes,
    });
    return 'transaction_draft';
  }
  if (draft.type === 'lot_create') {
    await createLotForFarm({ farmId, name: draft.name, purpose: draft.purpose, managementFamily: draft.managementFamily, description: draft.description });
    return 'lot_create';
  }
  if (draft.type === 'pasture_create') {
    await createPastureForFarm({ farmId, name: draft.name, areaHectares: draft.areaHectares == null ? undefined : String(draft.areaHectares), pastureStatus: draft.pastureStatus, notes: draft.notes });
    return 'pasture_create';
  }
  if (draft.type === 'feed_product_create') {
    await createFeedProductForFarm({ farmId, name: draft.name, category: draft.category, supplierName: draft.supplierName, dailyConsumptionKg: draft.dailyConsumptionKg == null ? undefined : String(draft.dailyConsumptionKg), notes: draft.notes });
    return 'feed_product_create';
  }
  if (draft.type === 'contact_create') {
    await createContactForFarm({ farmId, type: draft.contactType, name: draft.name, taxId: draft.taxId, email: draft.email, phone: draft.phone, notes: draft.notes });
    return 'contact_create';
  }
  if (draft.type === 'contact_update') {
    const contact = await resolveContactReference(farmId, draft.contactReference);
    await updateContactForFarm({ farmId, contactId: contact.id, fields: draft.fields });
    return 'contact_update';
  }
  if (draft.type === 'document_update') {
    const document = await resolveDocumentReference(farmId, draft.documentReference);
    const fields = draft.fields;
    await updateDocumentMetadata(document.id, {
      title: fields.title ?? document.title,
      documentType: fields.documentType ?? document.documentType,
      status: document.status,
      documentDate: fields.documentDate === undefined ? document.documentDate : fields.documentDate,
      supplierName: fields.supplierName === undefined ? document.supplierName : fields.supplierName,
      customerName: fields.customerName === undefined ? document.customerName : fields.customerName,
      invoiceNumber: fields.invoiceNumber === undefined ? document.invoiceNumber : fields.invoiceNumber,
      totalAmount: fields.totalAmount === undefined ? document.totalAmount : fields.totalAmount == null ? null : String(fields.totalAmount),
      currency: fields.currency ?? document.currency,
      notes: fields.notes === undefined ? document.notes : fields.notes,
    });
    return 'document_update';
  }
  if (draft.type === 'animal_parent_update') {
    const child = await resolveAnimalReference(farmId, draft.animalReference);
    const parent = draft.parentReference ? await resolveAnimalReference(farmId, draft.parentReference, draft.relationship === 'mother' ? 'female' : 'male') : null;
    await setAnimalParentForFarm({ farmId, childAnimalId: child.animal.id, parentAnimalId: parent?.animal.id ?? null, relationship: draft.relationship });
    return 'animal_parent_update';
  }
  if (draft.type === 'feed_plan_create') {
    await createFeedPlanForFarm({ farmId, name: draft.name, stage: draft.stage, notes: draft.notes });
    return 'feed_plan_create';
  }
  if (draft.type === 'feed_plan_line_add') {
    const plan = await resolveNamedReference(await getFeedPlansForFarm(farmId), draft.planReference, 'feed_plan');
    const product = await resolveFeedProductReference(farmId, draft.productReference);
    await createFeedPlanLineForFarm({
      farmId,
      feedPlanId: plan.id,
      feedProductId: product.id,
      quantityKgPerDay: draft.quantityKgPerDay == null ? undefined : String(draft.quantityKgPerDay),
      quantityUnit: draft.quantityUnit,
      frequency: draft.frequency,
      quantityScope: draft.quantityScope,
      schedule: draft.schedule,
      optional: draft.optional,
      notes: draft.notes,
    });
    return 'feed_plan_line_add';
  }
  if (draft.type === 'feed_plan_assign') {
    const plan = await resolveNamedReference(await getFeedPlansForFarm(farmId), draft.planReference, 'feed_plan');
    if (draft.target.kind === 'animal') {
      const animal = await resolveAnimalReference(farmId, draft.target.reference);
      await assignFeedPlanToAnimalForFarm({ farmId, feedPlanId: plan.id, animalId: animal.animal.id, startDate: draft.startDate, endDate: draft.endDate, replaceExisting: draft.replaceExisting });
    } else {
      const lot = await resolveLotReference(farmId, draft.target.reference);
      await assignFeedPlanToLotForFarm({ farmId, feedPlanId: plan.id, lotId: lot.id, startDate: draft.startDate, endDate: draft.endDate, replaceExisting: draft.replaceExisting });
    }
    return 'feed_plan_assign';
  }
  if (draft.type === 'animal_feed_record') {
    const animal = await resolveAnimalReference(farmId, draft.animalReference);
    const product = draft.productReference ? await resolveFeedProductReference(farmId, draft.productReference) : null;
    await createAnimalFeedRecordForFarm({ farmId, animalId: animal.animal.id, feedProductId: product?.id, recordDate: draft.recordDate, quantityKg: draft.quantityKg == null ? undefined : String(draft.quantityKg), notes: draft.notes });
    return 'animal_feed_record';
  }

  const animalReference = draft.type === 'breeding' ? draft.femaleReference : draft.animalReference;
  const animal = await resolveAnimalReference(farmId, animalReference);
  if (draft.type === 'heat_detection') {
    await createHeatDetection(farmId, { animalId: animal.animal.id, detectionDate: draft.detectionDate, intensity: draft.intensity, method: draft.method, notes: draft.notes });
    return 'heat_detection';
  }
  if (draft.type === 'breeding') {
    const sire = draft.sire?.kind === 'animal' ? await resolveAnimalReference(farmId, draft.sire.reference, 'male') : null;
    await createBreedingEvent(farmId, { femaleId: animal.animal.id, eventDate: draft.eventDate, method: draft.method, status: draft.status, sireId: sire?.animal.id, sireName: draft.sire?.kind === 'external' ? draft.sire.name : undefined, sireBreed: draft.sireBreed, semenBatch: draft.semenBatch, technician: draft.technician, expectedBirthDate: draft.expectedBirthDate, notes: draft.notes });
    return 'breeding';
  }
  if (draft.type === 'pregnancy_check') {
    await createPregnancyCheck(farmId, { animalId: animal.animal.id, checkDate: draft.checkDate, method: draft.method, result: draft.result, expectedBirthDate: draft.expectedBirthDate, notes: draft.notes });
    return 'pregnancy_check';
  }
  if (draft.type === 'gestation_event') {
    await createGestationEventForFarm({ farmId, animalId: animal.animal.id, eventType: draft.eventType, eventDate: draft.eventDate, outcome: draft.outcome, details: draft.details ? { description: draft.details } : {}, notes: draft.notes });
    return 'gestation_event';
  }
  if (draft.type === 'treatment') {
    const medication = draft.medicationReference
      ? await resolveMedicationReference(farmId, draft.medicationReference)
      : null;
    await createTreatment(farmId, {
      animalId: animal.animal.id,
      auditSource: 'gandino',
      medicationId: medication?.id,
      type: draft.treatmentType,
      description: draft.description,
      dosage: draft.dosage,
      administeredBy: draft.administeredBy,
      treatmentDate: draft.treatmentDate,
      status: draft.status,
      notes: draft.notes,
    });
    return 'treatment';
  }
  if (draft.type === 'animal_update') {
    await updateAnimalProfileFieldsForFarm({
      farmId,
      animalId: animal.animal.id,
      fields: draft.fields,
      source: 'gandino',
    });
    return 'animal_update';
  }
  if (draft.type === 'lot_move') {
    const lot = await resolveLotReference(farmId, draft.lotReference);
    await moveAnimalsToLot({
      farmId,
      animalIds: [animal.animal.id],
      lotId: lot.id,
      joinedAt: draft.joinedAt,
    });
    return 'lot_move';
  }

  if (draft.type === 'weight') {
    await createWeightRecord(farmId, {
      animalId: animal.animal.id,
      weightDate: draft.weightDate,
      weightKg: draft.weightKg,
      source: 'manual',
      auditSource: 'gandino',
      notes: draft.notes,
    });
    return 'weight';
  }

  await createAnimalNoteForFarm({
    farmId,
    animalId: animal.animal.id,
    eventDate: draft.eventDate,
    note: draft.note,
  });
  return 'animal_note';
}
