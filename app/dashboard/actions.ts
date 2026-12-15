'use server';

import { cuadernoActivityFromForm } from '@/lib/domain/cuaderno/cuaderno-form';

import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';

import {
  confirmDocumentExtraction,
  createAiDocumentExtraction,
  createFailedDocumentReadResult,
  createDocumentReadResult,
  deleteDocument,
  downloadDocumentFileBytes,
  getCompletedDocumentReadResultForFile,
  getDocumentDetail,
  linkDocumentToAnimal,
  getLatestDocumentExtraction,
  rejectDocumentExtraction,
  restoreDocument,
  setDocumentAnimals,
  updateDocumentMetadata,
  uploadDocumentForFarm,
} from '@/lib/domain/documents/document.service';
import { getDocumentToolsPath } from '@/lib/domain/documents/document-navigation';
import { validateDocumentExtractionResult } from '@/lib/ai/document-extraction.schema';
import { resolveTreatmentAnimals, resolveWeightAnimals } from '@/lib/domain/document-imports/animal-resolution';
import { getTreatmentImportFromReadResultMetadata } from '@/lib/domain/document-imports/treatment-import';
import { getWeightImportFromReadResultMetadata } from '@/lib/domain/document-imports/weight-import';
import { getAnimalImportFromReadResultMetadata } from '@/lib/domain/document-imports/animal-import';
import {
  DAIRY_IMPORT_DOCUMENT_TYPES,
  getDairyImportFromReadResultMetadata,
} from '@/lib/domain/document-imports/dairy-import';
import { isSupportedAnimalFile, parseAnimalFile } from '@/lib/domain/animals/animal-file';
import {
  confirmTreatmentImport,
  confirmWeightImport,
  type TreatmentImportDecision,
  type WeightImportDecision,
} from '@/lib/domain/document-imports/document-import.service';
import {
  assignAnimalsToLot,
  createAnimalForFarm,
  getAnimalDetailForFarm,
  getAnimalForFarm,
  getAnimalsForFarm,
  restoreAnimal,
  moveAnimalsToLot,
  retireAnimal,
  trashAnimal,
  uploadAnimalPhoto,
  updateAnimal,
  updateAnimalLotMemberships,
} from '@/lib/domain/animals/animal.service';
import { setAnimalParentForFarm, type AnimalParentRelationship } from '@/lib/domain/animals/animal-parent.service';
import { getAnimalGenealogy } from '@/lib/domain/animals/genealogy.service';
import { generateAutomaticAlertsForFarm } from '@/lib/domain/alerts/alert-generator';
import { createAlert, resolveAlert, updateAlert } from '@/lib/domain/alerts/alerts.service';
import {
  createFeedMovementForFarm,
  createFeedProductForFarm,
} from '@/lib/domain/feed/feed.service';
import {
  assignFeedPlanToLotForFarm,
  assignFeedPlanToAnimalForFarm,
  createAnimalFeedOverrideForFarm,
  createAnimalFeedRecordForFarm,
  createFeedPlanForFarm,
  createFeedPlanLineForFarm,
} from '@/lib/domain/feed/feed-plan.service';
import {
  createMedicationFromTemplate,
  createMedication,
  createTreatment,
  deleteTreatment,
  updateMedication,
  updateTreatment,
} from '@/lib/domain/health/health.service';
import {
  createLotForFarm,
  deleteLotForFarm,
  getLotsForFarm,
  updateLotForFarm,
} from '@/lib/domain/lots/lot.service';
import { normalizeLotAnimalIds } from '@/lib/domain/lots/lot-membership-form';
import { markAllNotificationsRead, markNotificationRead, deleteNotification } from '@/lib/domain/notifications/notification.service';
import {
  assignLotToPasture,
  createPastureForFarm,
  updatePastureSurfaceForFarm,
  updatePastureStatusForFarm,
  deletePastureForFarm,
} from '@/lib/domain/pastures/pasture.service';
import {
  createPastureZonesBatchForFarm,
  createPastureZoneForFarm,
  deletePastureZoneForFarm,
  updatePastureZoneForFarm,
} from '@/lib/domain/pastures/pasture-zone.service';
import type { PastureZoneKind, PastureZonePolygon } from '@/lib/domain/pastures/pasture-zone.types';
import { savePastureRestSettingsForFarm } from '@/lib/domain/pastures/pasture-rest-settings.service';
import {
  createCuadernoActivityForFarm,
  createGrazingOccupationForFarm,
  createMowingActivityForFarm,
  createOperationalUnitForFarm,
  createPastureSectorForFarm,
} from '@/lib/domain/operations/operations.service';
import {
  encodePastureCadastreDraft,
  lookupPastureInCadastre,
} from '@/lib/domain/pastures/catastro.service';
import {
  generateInvoicePdfForTransaction,
  generateMonthlyReportPdfForFarm,
} from '@/lib/domain/reports/pdf-generation.service';
import {
  createBirth,
  createBreedingEvent,
  createHeatDetection,
  updateBirth,
  updateBreedingEvent,
  updateHeatDetection,
} from '@/lib/domain/reproduction/reproduction.service';
import type { CreateBirthInput } from '@/lib/domain/reproduction/reproduction.types';
import {
  createGestationEventForFarm,
  updateGestationEventForFarm,
} from '@/lib/domain/reproduction/gestation-event.service';
import {
  canReuseDocumentReadResult,
  currentDocumentReaderVersion,
  getDocumentReadProvider,
  isSupportedForDocumentReading,
  readDocumentFile,
} from '@/lib/document-reading/document-reader.service';
import type { DocumentReadProvider } from '@/lib/document-reading/document-reading.types';
import { getLotImportFromReadResultMetadata } from '@/lib/document-reading/xlsx-reader';
import {
  createFarmForCurrentUser,
  changeFarmProductionType,
  assertCurrentUserCanDeleteFarmData,
  assertCurrentUserCanEditFarmData,
  getCurrentUserFarms,
  removeFarmMember,
  restoreFarmForCurrentUser,
  trashFarmForCurrentUser,
  updateFarmForCurrentUser,
  updateFarmMemberRole,
} from '@/lib/domain/farms/farm.service';
import {
  createTransactionFromDocument,
  createManualTransactionForFarm,
  getDocumentTransactionDefaults,
  setTransactionAnimals,
  deleteTransaction,
  updateTransaction,
} from '@/lib/domain/transactions/transaction.service';
import {
  createProductionCostEntry,
  deleteProductionCostEntry,
  upsertProductionCostProfile,
} from '@/lib/domain/production-costs/production-costs.service';
import { createWeightRecord, deleteWeightRecord, updateWeightRecord } from '@/lib/domain/weight/weight.service';
import { saveWeatherLocationForFarm } from '@/lib/domain/weather/weather.service';
import { defaultLocale, getLocale } from '@/lib/i18n/config';
import { localizePath } from '@/lib/i18n/navigation';
import {
  assertCurrentUserCanCreateAnimals,
  assertCurrentUserCanCreateFarm,
  assertCurrentUserFeature,
} from '@/lib/billing/entitlements';
import { consumeDocumentAnalysisQuotaForUser } from '@/lib/ai/document-analysis-quota.service';
import { enforceRateLimit, getClientIp } from '@/lib/rate-limit/rate-limit.service';
import { createClient } from '@/lib/supabase/server';
import { recordAuditEvent } from '@/lib/domain/audit/audit.service';

const maxDocumentFileSizeBytes = 10 * 1024 * 1024;
const maxAnalysisTextCharacters = 20_000;

function normalizeOptionalFormText(formData: FormData, name: string) {
  const value = String(formData.get(name) ?? '').trim();
  return value || undefined;
}

function parseBirthOffspring(formData: FormData, requireOne = true): NonNullable<CreateBirthInput['offspring']> {
  const raw = String(formData.get('offspring') ?? '').trim();
  if (!raw) throw new Error('birth_calves_required');
  let values: unknown;
  try {
    values = JSON.parse(raw);
  } catch {
    throw new Error('birth_calves_invalid');
  }
  if (!Array.isArray(values) || (requireOne && values.length < 1) || values.length > 8) throw new Error(requireOne ? 'birth_calves_required' : 'birth_calves_invalid');
  return values.map((value) => {
    if (value === null || typeof value !== 'object') throw new Error('birth_calves_invalid');
    const calf = value as Record<string, unknown>;
    const weightRaw = String(calf.weightKg ?? '').trim().replace(',', '.');
    const weightKg = weightRaw ? Number(weightRaw) : undefined;
    if (weightKg !== undefined && (!Number.isFinite(weightKg) || weightKg <= 0 || weightKg > 200)) throw new Error('birth_calf_weight_invalid');
    return {
      animalId: typeof calf.animalId === 'string' ? calf.animalId : undefined,
      earTag: typeof calf.earTag === 'string' ? calf.earTag : undefined,
      name: typeof calf.name === 'string' ? calf.name : undefined,
      sex: typeof calf.sex === 'string' ? calf.sex : 'unknown',
      outcome: typeof calf.outcome === 'string' ? calf.outcome as NonNullable<CreateBirthInput['offspring']>[number]['outcome'] : 'live',
      weightKg,
      sucklingStatus: typeof calf.sucklingStatus === 'string' ? calf.sucklingStatus as NonNullable<CreateBirthInput['offspring']>[number]['sucklingStatus'] : undefined,
      notes: typeof calf.notes === 'string' ? calf.notes : undefined,
    };
  });
}

function parseRequiredYesNo(formData: FormData, name: string) {
  const value = String(formData.get(name) ?? '');
  if (value === 'true' || value === 'yes') return true;
  if (value === 'false' || value === 'no') return false;
  throw new Error(`${name}_required`);
}

function normalizeOptionalFormNumber(formData: FormData, name: string) {
  const value = normalizeOptionalFormText(formData, name)?.replace(',', '.');

  if (!value) {
    return undefined;
  }

  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

async function getDashboardPath(locale: ReturnType<typeof getLocale>, farmId?: string) {
  const dashboardPath = localizePath(locale, '/dashboard');
  let basePath = dashboardPath;
  try {
    const referer = (await headers()).get('referer');
    if (referer) {
      const url = new URL(referer);
      if (url.pathname.includes('/dashboard')) {
        basePath = url.pathname;
      }
    }
  } catch {}
  return addFarmQuery(basePath, farmId);
}

function getDocumentDetailPath(
  locale: ReturnType<typeof getLocale>,
  documentId: string,
  farmId?: string,
) {
  return addFarmQuery(
    `${localizePath(locale, '/dashboard')}/documents/${documentId}`,
    farmId,
  );
}

function getProductionCostsPath(
  locale: ReturnType<typeof getLocale>,
  farmId: string,
  periodYear: string | number,
) {
  return addSearchParams(
    addFarmQuery(localizePath(locale, '/dashboard/economy/production-costs'), farmId),
    { year: periodYear },
  );
}

function addFarmQuery(path: string, farmId?: string) {
  const normalizedFarmId = farmId?.trim();

  if (!normalizedFarmId) {
    return path;
  }

  return `${path}?farm=${encodeURIComponent(normalizedFarmId)}`;
}

function addSearchParams(
  path: string,
  params: Record<string, string | number | null | undefined>,
) {
  const hashIndex = path.indexOf('#');
  const pathWithoutHash = hashIndex >= 0 ? path.slice(0, hashIndex) : path;
  const hash = hashIndex >= 0 ? path.slice(hashIndex) : '';
  const searchParams = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && String(value) !== '') {
      searchParams.set(key, String(value));
    }
  }

  const queryString = searchParams.toString();

  if (!queryString) {
    return path;
  }

  return `${pathWithoutHash}${pathWithoutHash.includes('?') ? '&' : '?'}${queryString}${hash}`;
}

const animalDetailTabs = new Set([
  'overview',
  'health',
  'breeding',
  'feeding',
  'weight',
  'photos',
  'genealogy',
  'documents',
  'economy',
]);

function getAnimalDetailReturnPath(
  locale: ReturnType<typeof getLocale>,
  farmId: string,
  formData: FormData,
  fallbackPath: string,
) {
  if (String(formData.get('returnTo') ?? '') !== 'animal-detail') {
    return fallbackPath;
  }

  const animalId = String(formData.get('detailAnimalId') ?? formData.get('animalId') ?? '').trim();
  if (!animalId) {
    return fallbackPath;
  }

  const requestedTab = String(formData.get('detailTab') ?? 'overview');
  const tab = animalDetailTabs.has(requestedTab) ? requestedTab : 'overview';
  return addSearchParams(
    addFarmQuery(localizePath(locale, '/dashboard/animals'), farmId),
    { animalId, animalTab: tab },
  );
}

function getAnimalErrorCode(error: unknown) {
  if (!(error instanceof Error)) {
    return 'saveError';
  }

  return (
    {
      animal_ear_tag_required: 'earTagRequired',
      animal_ear_tag_duplicate: 'duplicateEarTag',
      animal_birth_date_invalid: 'invalidDate',
      animal_entry_date_invalid: 'invalidDate',
      animal_exit_date_invalid: 'invalidDate',
      animal_exit_before_entry: 'exitBeforeEntry',
      animal_not_found: 'notFound',
      animal_parent_not_found: 'parentNotFound',
      animal_parent_relationship_invalid: 'parentRelationshipInvalid',
      animal_parent_self_reference: 'parentSelfReference',
      animal_parent_sex_invalid: 'parentSexInvalid',
      animal_already_retired: 'alreadyRetired',
      animal_trash_permission_denied: 'trashPermissionDenied',
      animal_trash_not_found: 'trashNotFound',
      billing_animal_limit_reached: 'billingAnimalLimit',
      billing_feature_unavailable: 'billingFeatureUnavailable',
      rate_limited: 'rateLimited',
    }[error.message] ?? 'saveError'
  );
}

function getAnimalRestoreErrorCode(error: unknown) {
  if (!(error instanceof Error)) return 'restoreFailed';

  return ({
    animal_restore_permission_denied: 'restorePermissionDenied',
    animal_restore_expired: 'restoreExpired',
    animal_restore_not_found: 'restoreNotFound',
    animal_restore_duplicate: 'restoreDuplicate',
  }[error.message] ?? 'restoreFailed');
}

function getAnimalPhotoErrorCode(error: unknown) {
  if (!(error instanceof Error)) {
    return 'photoUploadError';
  }

  return (
    {
      animal_photo_required: 'photoRequired',
      animal_photo_type_invalid: 'photoTypeInvalid',
      animal_photo_too_large: 'photoTooLarge',
      animal_not_found: 'notFound',
    }[error.message] ?? 'photoUploadError'
  );
}

function getLotErrorCode(error: unknown) {
  if (!(error instanceof Error)) {
    return 'saveError';
  }

  return (
    {
      lot_name_required: 'lotNameRequired',
      lot_id_required: 'lotNotFound',
      lot_not_found: 'lotNotFound',
      lot_archived: 'lotArchived',
      lot_has_history: 'lotHasHistory',
      lot_duplicate: 'lotDuplicate',
      lot_family_conflict: 'lotFamilyConflict',
      lot_move_date_invalid: 'lotDateInvalid',
      lot_move_date_before_membership: 'lotDateBeforeMembership',
      animal_not_active: 'animalNotActive',
      billing_feature_unavailable: 'billingFeatureUnavailable',
      rate_limited: 'rateLimited',
    }[error.message] ?? 'saveError'
  );
}

function getFeedErrorCode(error: unknown) {
  if (!(error instanceof Error)) {
    return 'saveError';
  }

  return (
    {
      feed_name_required: 'nameRequired',
      feed_product_duplicate: 'productDuplicate',
      feed_product_required: 'productRequired',
      feed_quantity_invalid: 'quantityInvalid',
      feed_consumption_invalid: 'consumptionInvalid',
      feed_date_invalid: 'dateInvalid',
      feed_plan_name_required: 'planNameRequired',
      feed_plan_stage_invalid: 'planStageInvalid',
      feed_plan_duplicate: 'planDuplicate',
      feed_plan_required: 'planRequired',
      feed_plan_quantity_invalid: 'planQuantityInvalid',
      feed_plan_unit_invalid: 'planUnitInvalid',
      feed_plan_frequency_invalid: 'planFrequencyInvalid',
      feed_plan_scope_invalid: 'planScopeInvalid',
      feed_assignment_date_invalid: 'dateInvalid',
      feed_assignment_dates_invalid: 'dateOrderInvalid',
      animal_feed_date_invalid: 'dateInvalid',
      animal_feed_quantity_invalid: 'quantityInvalid',
      animal_required: 'animalRequired',
      lot_required: 'lotRequired',
      feed_assignment_confirmation_required: 'confirmationRequired',
      feed_assignment_duplicate: 'assignmentDuplicate',
      gestation_event_required: 'eventRequired',
      rate_limited: 'rateLimited',
    }[error.message] ?? 'saveError'
  );
}

function logDocumentAnalysisDebug(
  message: string,
  context: Record<string, unknown>,
) {
  if (process.env.NODE_ENV !== 'development') {
    return;
  }

  console.info(
    '[gandeo:document-analysis]',
    message,
    JSON.stringify(context),
  );
}

function getTextForAnalysis(input: {
  text: string | null;
  markdown: string | null;
}) {
  const text = (input.markdown || input.text || '').trim();

  if (!text) {
    throw new Error('document_read_failed');
  }

  if (text.length > maxAnalysisTextCharacters) {
    return {
      text: text.slice(0, maxAnalysisTextCharacters),
      warning: 'El texto extraído se truncó para el análisis.',
    };
  }

  return {
    text,
    warning: null,
  };
}

function getAnalysisErrorCode(error: unknown) {
  if (!(error instanceof Error)) {
    return 'analysisFailed';
  }

  if (
    error.message === 'unsupported_format' ||
    error.message === 'unsupported_read_format'
  ) {
    return 'unsupportedReadFormat';
  }

  if (
    error.message === 'insufficient_text' ||
    error.message === 'document_read_failed'
  ) {
    return 'readFailed';
  }

  if (error.message === 'pdf_text_extraction_failed') {
    return 'insufficientText';
  }

  if (error.message === 'missing_opencode_go_api_key') {
    return 'missingAiKey';
  }

  if (error.message === 'missing_mistral_api_key') {
    return 'missingReaderKey';
  }

  if (error.message === 'opencode_go_empty_response') {
    return 'modelNoResponse';
  }

  if (error.message === 'opencode_go_truncated_response') {
    return 'modelResponseTooLong';
  }

  if (error.message === 'ai_provider_credits_exhausted') {
    return 'providerCreditsExhausted';
  }

  if (error.message === 'ai_provider_auth_error') {
    return 'providerAuthError';
  }

  if (
    error.message === 'ai_provider_error' ||
    error.message.startsWith('ai_provider_')
  ) {
    return 'providerError';
  }

  if (error.message === 'invalid_ai_response') {
    return 'invalidResponse';
  }

  if (error.message === 'low_quality_ai_extraction') {
    return 'insufficientInformation';
  }

  if (error.message === 'pending_draft') {
    return 'pendingDraft';
  }

  if (error.message === 'document_analysis_quota_reached') {
    return 'documentAnalysisQuotaReached';
  }

  return 'analysisFailed';
}

async function reportDocumentAnalysisFailure(...args: unknown[]) {
  void args;
  return false;
}

async function runDocumentAnalysis(documentId: string, userId: string) {
  let analysisPhase:
    | 'load_document'
    | 'ocr'
    | 'model_request'
    | 'model_parse'
    | 'schema_validation'
    | 'database_insert' = 'load_document';
  let debugContext: Record<string, unknown> = {
    documentId,
  };
  let readFailureContext: {
    documentId: string;
    farmId: string;
    documentFileId: string;
    provider: DocumentReadProvider;
    sourceMimeType: string | null;
  } | null = null;
  const readerAttempts: string[] = [];

  try {
    const document = await getDocumentDetail(documentId);
    const file = document?.files[0];

    if (!document || !file) {
      throw new Error('analysis_failed');
    }

    debugContext = {
      documentId: document.id,
      farmId: document.farmId,
      mimeType: file.mimeType,
    };
    readFailureContext = {
      documentId: document.id,
      farmId: document.farmId,
      documentFileId: file.id,
      provider: getDocumentReadProvider(file),
      sourceMimeType: file.mimeType,
    };
    logDocumentAnalysisDebug('load_document:ok', debugContext);

    const latestExtraction = await getLatestDocumentExtraction(documentId);

    if (
      latestExtraction?.status === 'needs_review' ||
      latestExtraction?.status === 'confirmed'
    ) {
      throw new Error('pending_draft');
    }

    await consumeDocumentAnalysisQuotaForUser(userId);

    if (!isSupportedForDocumentReading(file)) {
      throw new Error('unsupported_read_format');
    }

    let readResult = await getCompletedDocumentReadResultForFile(file.id);

    if (!canReuseDocumentReadResult(file, readResult)) {
      readResult = null;
    }

    if (!readResult) {
      analysisPhase = 'ocr';
      logDocumentAnalysisDebug('ocr:start', debugContext);
      const bytes = await downloadDocumentFileBytes(file);
      readerAttempts.push(getDocumentReadProvider(file));
      const output = await readDocumentFile(file, bytes);
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      const contentHash = Array.from(new Uint8Array(digest), (byte) =>
        byte.toString(16).padStart(2, '0'),
      ).join('');
      output.metadata = {
        ...(output.metadata ?? {}),
        contentHash,
        readerVersion: currentDocumentReaderVersion,
      };
      readResult = await createDocumentReadResult({
        documentId: document.id,
        farmId: document.farmId,
        documentFileId: file.id,
        sourceMimeType: file.mimeType,
        output,
      });
      logDocumentAnalysisDebug('ocr:completed', {
        ...debugContext,
        readResultId: readResult.id,
      });
    } else {
      logDocumentAnalysisDebug('ocr:reuse_completed_read_result', {
        ...debugContext,
        readResultId: readResult.id,
      });
    }

    const analysisText = getTextForAnalysis({
      text: readResult.extractedText,
      markdown: readResult.extractedMarkdown,
    });
    debugContext = {
      ...debugContext,
      readResultId: readResult.id,
      textLength: analysisText.text.length,
    };
    logDocumentAnalysisDebug('model_request:prepared_text', debugContext);
    const lotImport = getLotImportFromReadResultMetadata(readResult.metadata);
    const treatmentImport = getTreatmentImportFromReadResultMetadata(
      readResult.metadata,
    );
    const weightImport = getWeightImportFromReadResultMetadata(
      readResult.metadata,
    );
    const animalImport = getAnimalImportFromReadResultMetadata(readResult.metadata);
    const hasDairyImportType = DAIRY_IMPORT_DOCUMENT_TYPES.some(
      (documentType) => documentType === document.documentType,
    );
    const hasDeterministicImport = Boolean(
      lotImport || animalImport || treatmentImport.length > 0 || weightImport.length > 0 || hasDairyImportType,
    );
    const deterministicBase = () => validateDocumentExtractionResult({
        document_type: treatmentImport.length > 0 ? 'health_document' : 'other',
        document_date: null,
        supplier_name: null,
        customer_name: null,
        invoice_number: null,
        base_amount: null,
        tax_amount: null,
        tax_percentage: null,
        total_amount: null,
        currency: 'EUR',
        title_suggestion: document.title,
        notes_suggestion: null,
        confidence: 0.95,
        warnings: [],
      });
    if (!hasDeterministicImport) throw new Error('unsupported_read_format');
    const extractedData = deterministicBase();
    if (lotImport) {
      extractedData.lots = lotImport.lots;
      extractedData.lotAssignments = lotImport.lotAssignments;
    }

    if (animalImport) {
      extractedData.animals = animalImport.animals;
      extractedData.warnings = [...new Set([...extractedData.warnings, ...animalImport.warnings])];
    }

    if (treatmentImport.length > 0 || weightImport.length > 0) {
      const animals = await getAnimalsForFarm(document.farmId);
      if (treatmentImport.length > 0) {
        extractedData.treatments = resolveTreatmentAnimals(
          treatmentImport,
          animals,
        );
      }
      if (weightImport.length > 0) {
        extractedData.weights = resolveWeightAnimals(
          weightImport,
          animals,
        );
      }
    }

    if (hasDairyImportType) {
      const animals = document.documentType === 'milk_production_report'
        ? await getAnimalsForFarm(document.farmId)
        : [];
      const dairyImport = getDairyImportFromReadResultMetadata(
        readResult.metadata,
        document.documentType,
        animals,
      );
      if (dairyImport) {
        extractedData.dairyImport = dairyImport;
        extractedData.warnings = [...new Set([
          ...extractedData.warnings,
          ...dairyImport.warnings,
          ...dairyImport.rows.flatMap((row) => row.validationErrors.map((code) => `dairy_import:${code}`)),
        ])];
      }
    }

    analysisPhase = 'database_insert';
    await createAiDocumentExtraction({
      documentId: document.id,
      farmId: document.farmId,
      extractedData,
      warnings: [
        ...(analysisText.warning ? [analysisText.warning] : []),
        ...extractedData.warnings,
      ],
      confidence: extractedData.confidence,
    });
    logDocumentAnalysisDebug('database_insert:created_extraction', debugContext);
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'unknown_error';
    const failedPhase =
      errorMessage === 'invalid_ai_response'
        ? 'model_parse'
        : errorMessage === 'low_quality_ai_extraction'
          ? 'schema_validation'
          : analysisPhase;

    logDocumentAnalysisDebug('analysis:failed', {
      ...debugContext,
      phase: failedPhase,
      error: errorMessage,
    });

    if (failedPhase === 'ocr' && readFailureContext) {
      try {
        await createFailedDocumentReadResult({
          ...readFailureContext,
          errorMessage,
          metadata: {
            phase: failedPhase,
            readerAttempts,
          },
        });
      } catch (readResultError) {
        logDocumentAnalysisDebug('analysis:failed_read_result_not_persisted', {
          ...debugContext,
          phase: failedPhase,
          error:
            readResultError instanceof Error
              ? readResultError.message
              : 'unknown_error',
        });
      }
    }

    throw error;
  }
}

export async function createFirstFarm(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const dashboardPath = localizePath(locale, '/dashboard');
  let createdFarmId: string | null = null;

  try {
    await assertCurrentUserCanCreateFarm();
    const farm = await createFarmForCurrentUser({
      name: String(formData.get('name') ?? ''),
      province: String(formData.get('province') ?? ''),
      municipality: String(formData.get('municipality') ?? ''),
      rega: String(formData.get('rega') ?? ''),
      farmType: String(formData.get('farmType') ?? 'beef_cattle') as 'beef_cattle' | 'dairy_cattle',
      dairyProcessingEnabled: formData.get('dairyProcessingEnabled') === 'on',
    });
    createdFarmId = farm.id;
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'No se pudo crear la explotacion.';
    redirect(addSearchParams(dashboardPath, { error: message }));
  }

  revalidatePath(dashboardPath);
  redirect(await getDashboardPath(locale, createdFarmId ?? undefined));
}

function getFarmTrashErrorCode(error: unknown) {
  if (!(error instanceof Error)) {
    return 'trashFailed';
  }

  return (
    {
      farm_trash_permission_denied: 'trashPermissionDenied',
      farm_trash_confirmation_mismatch: 'trashConfirmationMismatch',
      farm_trash_last_active_farm: 'trashLastActiveFarm',
      farm_trash_not_found: 'trashNotFound',
      farm_restore_permission_denied: 'restorePermissionDenied',
      farm_restore_expired: 'restoreExpired',
      farm_restore_not_found: 'restoreNotFound',
    }[error.message] ?? 'trashFailed'
  );
}

export async function trashFarmAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const settingsPath = addFarmQuery(
    localizePath(locale, '/dashboard/settings/workspace'),
    farmId,
  );
  let remainingFarmId = '';

  try {

    await trashFarmForCurrentUser({
      farmId,
      confirmationName: String(formData.get('confirmationName') ?? ''),
    });
    const farms = await getCurrentUserFarms();
    remainingFarmId = farms[0]?.id ?? '';
  } catch (error) {
    redirect(addSearchParams(settingsPath, { trashError: getFarmTrashErrorCode(error) }));
  }

  const destination = addFarmQuery(
    localizePath(locale, '/dashboard/settings/workspace'),
    remainingFarmId,
  );
  revalidatePath(localizePath(locale, '/dashboard'));
  revalidatePath(localizePath(locale, '/dashboard/settings/workspace'));
  redirect(addSearchParams(destination, { trashMessage: 'farmTrashed' }));
}

export async function restoreFarmAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const returnToTrash = String(formData.get('returnTo') ?? '') === 'trash';
  const fallbackPath = returnToTrash
    ? localizePath(locale, '/dashboard/settings/trash')
    : localizePath(locale, '/dashboard/settings/workspace');

  try {

    await restoreFarmForCurrentUser(farmId);
  } catch (error) {
    redirect(addSearchParams(fallbackPath, { trashError: getFarmTrashErrorCode(error) }));
  }

  const destination = addFarmQuery(fallbackPath, farmId);
  revalidatePath(localizePath(locale, '/dashboard'));
  revalidatePath(fallbackPath);
  redirect(addSearchParams(destination, { trashMessage: 'farmRestored' }));
}

function getFarmUpdateErrorCode(error: unknown) {
  if (!(error instanceof Error)) return 'farmUpdateFailed';

  return ({
    farm_update_name_invalid: 'farmUpdateNameInvalid',
    farm_update_rega_invalid: 'farmUpdateRegaInvalid',
    farm_update_permission_denied: 'farmUpdatePermissionDenied',
    farm_update_not_found: 'farmUpdateNotFound',
  }[error.message] ?? 'farmUpdateFailed');
}

export async function updateFarmAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const settingsPath = addFarmQuery(
    localizePath(locale, '/dashboard/settings/workspace'),
    farmId,
  );

  try {
    await updateFarmForCurrentUser({
      farmId,
      name: String(formData.get('name') ?? ''),
      rega: String(formData.get('rega') ?? ''),
      province: String(formData.get('province') ?? ''),
      municipality: String(formData.get('municipality') ?? ''),
    });
  } catch (error) {
    redirect(addSearchParams(settingsPath, { farmUpdateError: getFarmUpdateErrorCode(error) }));
  }

  revalidatePath(localizePath(locale, '/dashboard'));
  revalidatePath(localizePath(locale, '/dashboard/settings/workspace'));
  redirect(addSearchParams(settingsPath, { farmUpdateMessage: 'farmUpdated' }));
}

export async function changeFarmProductionTypeAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const settingsPath = addFarmQuery(
    localizePath(locale, '/dashboard/settings/workspace'),
    farmId,
  );

  try {
    await changeFarmProductionType({
      farmId,
      farmType: String(formData.get('farmType') ?? '') as 'beef_cattle' | 'dairy_cattle',
      dairyProcessingEnabled: formData.get('dairyProcessingEnabled') === 'on',
      impactConfirmed: formData.get('impactConfirmed') === 'on',
    });
  } catch (error) {
    const code = error instanceof Error
      ? ({
          farm_production_type_permission_denied: 'permissionDenied',
          farm_production_type_confirmation_required: 'confirmationRequired',
          farm_production_type_has_specific_records: 'blocked',
        }[error.message] ?? 'error')
      : 'error';
    redirect(addSearchParams(settingsPath, { farmProductionError: code }));
  }

  revalidatePath(localizePath(locale, '/dashboard'));
  revalidatePath(localizePath(locale, '/dashboard/settings/workspace'));
  redirect(addSearchParams(settingsPath, { farmProductionMessage: 'success' }));
}

function getFarmMemberErrorCode(error: unknown) {
  if (!(error instanceof Error)) {
    return 'memberSaveError';
  }

  return (
    {
      farm_invite_permission_denied: 'memberPermissionDenied',
      farm_invite_email_invalid: 'memberEmailInvalid',
      farm_invite_role_invalid: 'memberRoleInvalid',
      farm_member_already_exists: 'memberAlreadyExists',
      farm_member_permission_denied: 'memberPermissionDenied',
      farm_member_role_invalid: 'memberRoleInvalid',
      billing_feature_unavailable: 'billingFeatureUnavailable',
      farm_owner_role_locked: 'ownerRoleLocked',
      farm_owner_cannot_be_removed: 'ownerRemoveLocked',
      farm_member_cannot_remove_self: 'memberCannotRemoveSelf',
      farm_member_not_found: 'memberNotFound',
      farm_invitation_not_found: 'invitationNotFound',
    }[error.message] ?? 'memberSaveError'
  );
}

export async function inviteFarmMemberAction(formData: FormData) {
  void formData; throw new Error("local_only");
}
export async function cancelFarmInvitationAction(formData: FormData) {
  void formData; throw new Error("local_only");
}
export async function resendFarmInvitationAction(formData: FormData) {
  void formData; throw new Error("local_only");
}
export async function updateFarmMemberRoleAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);

  try {

    await assertCurrentUserFeature('farm_invites');
    await updateFarmMemberRole({
      memberId: String(formData.get('memberId') ?? ''),
      role: String(formData.get('role') ?? 'member') as never,
    });
  } catch (error) {
    redirect(addSearchParams(dashboardPath, {
      memberError: getFarmMemberErrorCode(error),
    }));
  }

  revalidatePath(dashboardPath);
  redirect(addSearchParams(dashboardPath, { memberMessage: 'memberUpdated' }));
}

export async function removeFarmMemberAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);

  try {

    await removeFarmMember(String(formData.get('memberId') ?? ''));
  } catch (error) {
    redirect(addSearchParams(dashboardPath, {
      memberError: getFarmMemberErrorCode(error),
    }));
  }

  revalidatePath(dashboardPath);
  redirect(addSearchParams(dashboardPath, { memberMessage: 'memberRemoved' }));
}

export async function uploadDocument(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const file = formData.get('file');
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);
  let uploadedDocumentId: string | null = null;

  try {
    await assertCurrentUserCanEditFarmData(farmId);
    const headersList = await headers();
    await enforceRateLimit({
      action: 'document.upload',
      identifiers: [farmId, getClientIp(headersList)],
    });

    if (!(file instanceof File)) {
      throw new Error('fileRequired');
    }

    if (file.size > maxDocumentFileSizeBytes) {
      redirect(addSearchParams(dashboardPath, { documentError: 'fileTooLarge' }));
    }

    const document = await uploadDocumentForFarm({
      farmId,
      file,
      title: String(formData.get('title') ?? ''),
      documentType: String(formData.get('documentType') ?? 'unknown'),
      notes: String(formData.get('notes') ?? ''),
    });
    uploadedDocumentId = document.id;
  } catch (error) {
    if (error instanceof Error && error.message === 'rate_limited') {
      redirect(addSearchParams(dashboardPath, { documentError: 'rateLimited' }));
    }

    const code = error instanceof Error && [
      'titleTooLong',
      'fileRequired',
      'fileTooLarge',
      'fileTypeNotAllowed',
    ].includes(error.message)
      ? error.message
      : 'uploadError';
    redirect(addSearchParams(dashboardPath, { documentError: code }));
  }

  revalidatePath(dashboardPath);
  redirect(
    addSearchParams(getDocumentDetailPath(locale, uploadedDocumentId ?? '', farmId), {
      autoAnalyze: '1',
      documentMessage: 'uploaded',
    }),
  );
}

function getDocumentDeleteErrorCode(error: unknown) {
  if (!(error instanceof Error)) {
    return 'deleteError';
  }

  return (
    {
      document_not_found: 'deleteNotFound',
      document_trash_not_found: 'deleteNotFound',
      document_file_delete_failed: 'deleteFileError',
      document_delete_permission_denied: 'deletePermissionDenied',
    }[error.message] ?? 'deleteError'
  );
}

function getDocumentRestoreErrorCode(error: unknown) {
  if (!(error instanceof Error)) return 'restoreFailed';

  return ({
    document_restore_permission_denied: 'restorePermissionDenied',
    document_restore_expired: 'restoreExpired',
    document_restore_not_found: 'restoreNotFound',
  }[error.message] ?? 'restoreFailed');
}

export async function deleteDocumentAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const documentId = String(formData.get('documentId') ?? '');
  const farmId = String(formData.get('farmId') ?? '');
  const currentPath = await getDashboardPath(locale, farmId);
  const toolsPath = getDocumentToolsPath(locale, farmId);

  try {
    await deleteDocument(documentId);
  } catch (error) {
    redirect(addSearchParams(currentPath, {
      documentError: getDocumentDeleteErrorCode(error),
    }));
  }

  revalidatePath(toolsPath);
  redirect(addSearchParams(toolsPath, { documentMessage: 'deleted' }));
}

export async function restoreDocumentAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const documentId = String(formData.get('documentId') ?? '');
  const farmId = String(formData.get('farmId') ?? '');
  const returnToTrash = String(formData.get('returnTo') ?? '') === 'trash';
  const toolsPath = returnToTrash
    ? addFarmQuery(localizePath(locale, '/dashboard/settings/trash'), farmId)
    : getDocumentToolsPath(locale, farmId);

  try {

    await restoreDocument(documentId);
  } catch (error) {
    redirect(addSearchParams(toolsPath, returnToTrash
      ? { trashError: getDocumentRestoreErrorCode(error) }
      : { documentError: getDocumentRestoreErrorCode(error) }));
  }

  revalidatePath(toolsPath);
  redirect(addSearchParams(toolsPath, returnToTrash
    ? { trashMessage: 'documentRestored' }
    : { documentMessage: 'restored' }));
}

export async function createMedicationAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);

  try {
    await createMedication(farmId, {
      name: String(formData.get('name') ?? ''),
      activeIngredient: normalizeOptionalFormText(formData, 'activeIngredient'),
      manufacturer: normalizeOptionalFormText(formData, 'manufacturer'),
      withdrawalDaysMeat: normalizeOptionalFormNumber(formData, 'withdrawalDaysMeat'),
      withdrawalDaysMilk: normalizeOptionalFormNumber(formData, 'withdrawalDaysMilk'),
      unit: normalizeOptionalFormText(formData, 'unit'),
      notes: normalizeOptionalFormText(formData, 'notes'),
    });
  } catch {
    redirect(addSearchParams(dashboardPath, { healthError: 'medicationCreateError' }));
  }

  revalidatePath(dashboardPath);
  redirect(addSearchParams(dashboardPath, { healthMessage: 'medicationCreated' }));
}

export async function updateMedicationAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const medicationId = String(formData.get('medicationId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);

  try {
    await updateMedication(farmId, medicationId, {
      name: String(formData.get('name') ?? ''),
      activeIngredient: normalizeOptionalFormText(formData, 'activeIngredient'),
      manufacturer: normalizeOptionalFormText(formData, 'manufacturer'),
      withdrawalDaysMeat: normalizeOptionalFormNumber(formData, 'withdrawalDaysMeat'),
      withdrawalDaysMilk: normalizeOptionalFormNumber(formData, 'withdrawalDaysMilk'),
      unit: normalizeOptionalFormText(formData, 'unit'),
      notes: normalizeOptionalFormText(formData, 'notes'),
    });
  } catch {
    redirect(addSearchParams(dashboardPath, { healthError: 'medicationCreateError' }));
  }

  revalidatePath(dashboardPath);
  redirect(addSearchParams(dashboardPath, { healthMessage: 'medicationCreated' }));
}

export async function createTreatmentAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);
  const returnPath = getAnimalDetailReturnPath(locale, farmId, formData, dashboardPath);

  try {
    const existingMedicationId = normalizeOptionalFormText(formData, 'medicationId');
    const medicationTemplateId = normalizeOptionalFormText(formData, 'medicationTemplateId');
    const newMedicationName = normalizeOptionalFormText(formData, 'newMedicationName');
    let medicationId = existingMedicationId;

    if (!medicationId && medicationTemplateId) {
      const medication = await createMedicationFromTemplate(farmId, medicationTemplateId);
      medicationId = medication.id;
    }

    if (!medicationId && newMedicationName) {
      const medication = await createMedication(farmId, {
        name: newMedicationName,
        activeIngredient: normalizeOptionalFormText(formData, 'newMedicationActiveIngredient'),
        manufacturer: normalizeOptionalFormText(formData, 'newMedicationManufacturer'),
        withdrawalDaysMeat: normalizeOptionalFormNumber(formData, 'newMedicationWithdrawalDaysMeat'),
        withdrawalDaysMilk: normalizeOptionalFormNumber(formData, 'newMedicationWithdrawalDaysMilk'),
        unit: normalizeOptionalFormText(formData, 'newMedicationUnit'),
        notes: normalizeOptionalFormText(formData, 'newMedicationNotes'),
      });
      medicationId = medication.id;
    }

    await createTreatment(farmId, {
      animalId: String(formData.get('animalId') ?? ''),
      medicationId,
      type: String(formData.get('type') ?? 'treatment') as never,
      description: String(formData.get('description') ?? ''),
      dosage: normalizeOptionalFormText(formData, 'dosage'),
      administeredBy: normalizeOptionalFormText(formData, 'administeredBy'),
      treatmentDate: String(formData.get('treatmentDate') ?? ''),
      status: String(formData.get('status') ?? 'completed') as never,
      notes: normalizeOptionalFormText(formData, 'notes'),
    });
  } catch {
    redirect(addSearchParams(returnPath, { healthError: 'treatmentCreateError' }));
  }

  revalidatePath(dashboardPath);
  redirect(addSearchParams(returnPath, { healthMessage: 'treatmentCreated' }));
}

export async function updateTreatmentAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const treatmentId = String(formData.get('treatmentId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);
  const returnPath = getAnimalDetailReturnPath(locale, farmId, formData, dashboardPath);

  try {
    const medicationTemplateId = normalizeOptionalFormText(formData, 'medicationTemplateId');
    let medicationId = normalizeOptionalFormText(formData, 'medicationId');

    if (!medicationId && medicationTemplateId) {
      const medication = await createMedicationFromTemplate(farmId, medicationTemplateId);
      medicationId = medication.id;
    }

    await updateTreatment(farmId, treatmentId, {
      animalId: String(formData.get('animalId') ?? ''),
      medicationId,
      type: String(formData.get('type') ?? 'treatment') as never,
      description: String(formData.get('description') ?? ''),
      dosage: normalizeOptionalFormText(formData, 'dosage'),
      administeredBy: normalizeOptionalFormText(formData, 'administeredBy'),
      treatmentDate: String(formData.get('treatmentDate') ?? ''),
      status: String(formData.get('status') ?? 'completed') as never,
      notes: normalizeOptionalFormText(formData, 'notes'),
    });
  } catch {
    redirect(addSearchParams(returnPath, { healthError: 'treatmentCreateError' }));
  }

  revalidatePath(dashboardPath);
  redirect(addSearchParams(returnPath, { healthMessage: 'treatmentCreated' }));
}

export async function deleteTreatmentAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const treatmentId = String(formData.get('treatmentId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);
  const returnPath = getAnimalDetailReturnPath(locale, farmId, formData, dashboardPath);

  try {

    await deleteTreatment(farmId, treatmentId);
  } catch {
    redirect(addSearchParams(returnPath, { healthError: 'treatmentDeleteError' }));
  }

  revalidatePath(dashboardPath);
  redirect(addSearchParams(returnPath, { healthMessage: 'treatmentDeleted' }));
}

export async function createHeatDetectionAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);
  const returnPath = getAnimalDetailReturnPath(locale, farmId, formData, dashboardPath);

  try {
    await createHeatDetection(farmId, {
      animalId: String(formData.get('animalId') ?? ''),
      detectionDate: String(formData.get('detectionDate') ?? ''),
      intensity: String(formData.get('intensity') ?? 'moderate') as never,
      method: normalizeOptionalFormText(formData, 'method') as never,
      notes: normalizeOptionalFormText(formData, 'notes'),
    });
  } catch {
    redirect(addSearchParams(returnPath, { breedingError: 'heatCreateError' }));
  }

  revalidatePath(dashboardPath);
  redirect(addSearchParams(returnPath, { breedingMessage: 'heatCreated' }));
}

export async function updateHeatDetectionAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const heatId = String(formData.get('heatId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);
  const returnPath = getAnimalDetailReturnPath(locale, farmId, formData, dashboardPath);

  try {
    await updateHeatDetection(farmId, heatId, {
      animalId: String(formData.get('animalId') ?? ''),
      detectionDate: String(formData.get('detectionDate') ?? ''),
      intensity: String(formData.get('intensity') ?? 'moderate') as never,
      method: normalizeOptionalFormText(formData, 'method') as never,
      notes: normalizeOptionalFormText(formData, 'notes'),
    });
  } catch {
    redirect(addSearchParams(returnPath, { breedingError: 'heatCreateError' }));
  }

  revalidatePath(dashboardPath);
  redirect(addSearchParams(returnPath, { breedingMessage: 'heatCreated' }));
}

export async function createBreedingEventAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);
  const returnPath = getAnimalDetailReturnPath(locale, farmId, formData, dashboardPath);

  try {
    await createBreedingEvent(farmId, {
      femaleId: String(formData.get('femaleId') ?? ''),
      method: String(formData.get('method') ?? 'ai') as never,
      status: String(formData.get('status') ?? 'pending') as never,
      eventDate: String(formData.get('eventDate') ?? ''),
      sireId: normalizeOptionalFormText(formData, 'sireId'),
      sireName: normalizeOptionalFormText(formData, 'sireName'),
      sireBreed: normalizeOptionalFormText(formData, 'sireBreed'),
      semenBatch: normalizeOptionalFormText(formData, 'semenBatch'),
      technician: normalizeOptionalFormText(formData, 'technician'),
      expectedBirthDate: normalizeOptionalFormText(formData, 'expectedBirthDate'),
      notes: normalizeOptionalFormText(formData, 'notes'),
    });
  } catch {
    redirect(addSearchParams(returnPath, { breedingError: 'breedingCreateError' }));
  }

  revalidatePath(dashboardPath);
  redirect(addSearchParams(returnPath, { breedingMessage: 'breedingCreated' }));
}

export async function updateBreedingEventAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const breedingEventId = String(formData.get('breedingEventId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);
  const returnPath = getAnimalDetailReturnPath(locale, farmId, formData, dashboardPath);

  try {
    await updateBreedingEvent(farmId, breedingEventId, {
      femaleId: String(formData.get('femaleId') ?? ''),
      method: String(formData.get('method') ?? 'ai') as never,
      eventDate: String(formData.get('eventDate') ?? ''),
      sireId: normalizeOptionalFormText(formData, 'sireId'),
      sireName: normalizeOptionalFormText(formData, 'sireName'),
      sireBreed: normalizeOptionalFormText(formData, 'sireBreed'),
      semenBatch: normalizeOptionalFormText(formData, 'semenBatch'),
      technician: normalizeOptionalFormText(formData, 'technician'),
      expectedBirthDate: normalizeOptionalFormText(formData, 'expectedBirthDate'),
      status: String(formData.get('status') ?? 'pending') as never,
      notes: normalizeOptionalFormText(formData, 'notes'),
    });
  } catch {
    redirect(addSearchParams(returnPath, { breedingError: 'breedingCreateError' }));
  }

  revalidatePath(dashboardPath);
  redirect(addSearchParams(returnPath, { breedingMessage: 'breedingCreated' }));
}

export async function createBirthAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);
  const returnPath = getAnimalDetailReturnPath(locale, farmId, formData, dashboardPath);

  try {
    await createBirth(farmId, {
      motherId: String(formData.get('motherId') ?? ''),
      breedingEventId: normalizeOptionalFormText(formData, 'breedingEventId'),
      birthDate: String(formData.get('birthDate') ?? ''),
      birthTime: normalizeOptionalFormText(formData, 'birthTime'),
      birthPlace: normalizeOptionalFormText(formData, 'birthPlace'),
      deliveryDifficulty: String(formData.get('deliveryDifficulty') ?? 'unknown') as CreateBirthInput['deliveryDifficulty'],
      deliveryIntervention: String(formData.get('deliveryIntervention') ?? 'unknown') as CreateBirthInput['deliveryIntervention'],
      veterinarianAttended: parseRequiredYesNo(formData, 'veterinarianAttended'),
      sireId: normalizeOptionalFormText(formData, 'sireId'),
      sireName: normalizeOptionalFormText(formData, 'sireName'),
      sireUnknown: String(formData.get('sireUnknown') ?? '') === 'on',
      complications: normalizeOptionalFormText(formData, 'complications'),
      assistedBy: normalizeOptionalFormText(formData, 'assistedBy'),
      notes: normalizeOptionalFormText(formData, 'notes'),
      offspring: parseBirthOffspring(formData),
    });
  } catch {
    redirect(addSearchParams(returnPath, { breedingError: 'birthCreateError' }));
  }

  revalidatePath(dashboardPath);
  redirect(addSearchParams(returnPath, { breedingMessage: 'birthCreated' }));
}

export async function updateBirthAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const birthId = String(formData.get('birthId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);
  const returnPath = getAnimalDetailReturnPath(locale, farmId, formData, dashboardPath);

  try {
    await updateBirth(farmId, birthId, {
      motherId: String(formData.get('motherId') ?? ''),
      birthDate: String(formData.get('birthDate') ?? ''),
      breedingEventId: normalizeOptionalFormText(formData, 'breedingEventId'),
      birthTime: normalizeOptionalFormText(formData, 'birthTime'),
      birthPlace: normalizeOptionalFormText(formData, 'birthPlace'),
      deliveryDifficulty: String(formData.get('deliveryDifficulty') ?? 'unknown') as CreateBirthInput['deliveryDifficulty'],
      deliveryIntervention: String(formData.get('deliveryIntervention') ?? 'unknown') as CreateBirthInput['deliveryIntervention'],
      veterinarianAttended: parseRequiredYesNo(formData, 'veterinarianAttended'),
      sireId: normalizeOptionalFormText(formData, 'sireId'),
      sireName: normalizeOptionalFormText(formData, 'sireName'),
      sireUnknown: String(formData.get('sireUnknown') ?? '') === 'on',
      complications: normalizeOptionalFormText(formData, 'complications'),
      assistedBy: normalizeOptionalFormText(formData, 'assistedBy'),
      notes: normalizeOptionalFormText(formData, 'notes'),
      offspring: parseBirthOffspring(formData, false),
    });
  } catch {
    redirect(addSearchParams(returnPath, { breedingError: 'birthCreateError' }));
  }

  revalidatePath(dashboardPath);
  redirect(addSearchParams(returnPath, { breedingMessage: 'birthCreated' }));
}

export async function createGestationEventAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);
  const returnPath = getAnimalDetailReturnPath(locale, farmId, formData, dashboardPath);
  try {
    await assertCurrentUserCanEditFarmData(farmId);
    const headersList = await headers();
    await enforceRateLimit({ action: 'animal.write', identifiers: [farmId, getClientIp(headersList)] });
    await createGestationEventForFarm({
      farmId,
      animalId: String(formData.get('animalId') ?? ''),
      breedingEventId: normalizeOptionalFormText(formData, 'breedingEventId'),
      eventType: String(formData.get('eventType') ?? 'other') as never,
      eventDate: String(formData.get('eventDate') ?? ''),
      outcome: normalizeOptionalFormText(formData, 'outcome') as never,
      details: {
        pregnancyWeeks: normalizeOptionalFormText(formData, 'pregnancyWeeks'),
        treatment: normalizeOptionalFormText(formData, 'treatment'),
      },
      notes: normalizeOptionalFormText(formData, 'notes'),
    });
  } catch (error) {
    const code = error instanceof Error && error.message === 'gestation_date_invalid'
      ? 'dateInvalid'
      : error instanceof Error && error.message === 'gestation_type_invalid'
        ? 'typeInvalid'
        : error instanceof Error && error.message === 'gestation_outcome_invalid'
          ? 'outcomeInvalid'
          : error instanceof Error && error.message === 'gestation_weeks_invalid'
            ? 'weeksInvalid'
            : error instanceof Error && error.message === 'gestation_details_invalid'
              ? 'detailsInvalid'
            : error instanceof Error && error.message === 'rate_limited'
              ? 'rateLimited'
              : 'eventCreateError';
    redirect(addSearchParams(returnPath, { breedingError: code }));
  }
  revalidatePath(dashboardPath);
  redirect(addSearchParams(returnPath, { breedingMessage: 'gestationEventCreated' }));
}

export async function updateGestationEventAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);
  const returnPath = getAnimalDetailReturnPath(locale, farmId, formData, dashboardPath);
  try {
    await assertCurrentUserCanEditFarmData(farmId);
    const headersList = await headers();
    await enforceRateLimit({ action: 'animal.write', identifiers: [farmId, getClientIp(headersList)] });
    await updateGestationEventForFarm({
      farmId,
      eventId: String(formData.get('eventId') ?? ''),
      animalId: String(formData.get('animalId') ?? ''),
      breedingEventId: normalizeOptionalFormText(formData, 'breedingEventId'),
      eventType: String(formData.get('eventType') ?? 'other') as never,
      eventDate: String(formData.get('eventDate') ?? ''),
      outcome: normalizeOptionalFormText(formData, 'outcome') as never,
      details: {
        pregnancyWeeks: normalizeOptionalFormText(formData, 'pregnancyWeeks'),
        treatment: normalizeOptionalFormText(formData, 'treatment'),
      },
      notes: normalizeOptionalFormText(formData, 'notes'),
    });
  } catch (error) {
    const code = error instanceof Error && error.message === 'gestation_date_invalid'
      ? 'dateInvalid'
      : error instanceof Error && error.message === 'gestation_type_invalid'
        ? 'typeInvalid'
        : error instanceof Error && error.message === 'gestation_outcome_invalid'
          ? 'outcomeInvalid'
          : error instanceof Error && error.message === 'gestation_weeks_invalid'
            ? 'weeksInvalid'
          : error instanceof Error && error.message === 'gestation_details_invalid'
            ? 'detailsInvalid'
            : error instanceof Error && error.message === 'rate_limited'
              ? 'rateLimited'
        : 'eventUpdateError';
    redirect(addSearchParams(returnPath, { breedingError: code }));
  }
  revalidatePath(dashboardPath);
  redirect(addSearchParams(returnPath, { breedingMessage: 'gestationEventUpdated' }));
}

export async function createWeightRecordAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);
  const returnPath = getAnimalDetailReturnPath(locale, farmId, formData, dashboardPath);
  const weightKg = normalizeOptionalFormNumber(formData, 'weightKg');

  try {
    if (!weightKg) {
      throw new Error('weight_required');
    }

    await createWeightRecord(farmId, {
      animalId: String(formData.get('animalId') ?? ''),
      weightKg,
      weightDate: String(formData.get('weightDate') ?? ''),
      source: String(formData.get('source') ?? 'manual') as never,
      notes: normalizeOptionalFormText(formData, 'notes'),
    });
  } catch {
    redirect(addSearchParams(returnPath, { weightError: 'weightCreateError' }));
  }

  revalidatePath(dashboardPath);
  redirect(addSearchParams(returnPath, { weightMessage: 'weightCreated' }));
}

export async function updateWeightRecordAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const recordId = String(formData.get('recordId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);
  const returnPath = getAnimalDetailReturnPath(locale, farmId, formData, dashboardPath);
  const weightKg = normalizeOptionalFormNumber(formData, 'weightKg');

  try {
    if (!weightKg) {
      throw new Error('weight_required');
    }

    await updateWeightRecord(farmId, recordId, {
      animalId: String(formData.get('animalId') ?? ''),
      weightKg,
      weightDate: String(formData.get('weightDate') ?? ''),
      source: String(formData.get('source') ?? 'manual') as never,
      notes: normalizeOptionalFormText(formData, 'notes'),
    });
  } catch {
    redirect(addSearchParams(returnPath, { weightError: 'weightCreateError' }));
  }

  revalidatePath(dashboardPath);
  redirect(addSearchParams(returnPath, { weightMessage: 'weightCreated' }));
}

export async function deleteWeightRecordAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const recordId = String(formData.get('recordId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);
  const returnPath = getAnimalDetailReturnPath(locale, farmId, formData, dashboardPath);

  try {

    await deleteWeightRecord(farmId, recordId);
  } catch {
    redirect(addSearchParams(returnPath, { weightError: 'weightDeleteError' }));
  }

  revalidatePath(dashboardPath);
  redirect(addSearchParams(returnPath, { weightMessage: 'weightDeleted' }));
}

export async function createAlertAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);

  try {
    await createAlert(farmId, {
      type: String(formData.get('type') ?? 'custom') as never,
      category: String(formData.get('category') ?? 'other') as never,
      title: String(formData.get('title') ?? ''),
      description: normalizeOptionalFormText(formData, 'description'),
      dueDate: normalizeOptionalFormText(formData, 'dueDate'),
      priority: String(formData.get('priority') ?? 'medium') as never,
    });
  } catch {
    redirect(addSearchParams(dashboardPath, { alertsError: 'alertCreateError' }));
  }

  revalidatePath(dashboardPath);
  redirect(addSearchParams(dashboardPath, { alertsMessage: 'alertCreated' }));
}

export async function updateAlertAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const alertId = String(formData.get('alertId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);
  const resolved = String(formData.get('resolved') ?? '') === 'on';

  try {
    await updateAlert(farmId, alertId, {
      type: String(formData.get('type') ?? 'custom') as never,
      category: String(formData.get('category') ?? 'other') as never,
      title: String(formData.get('title') ?? ''),
      description: normalizeOptionalFormText(formData, 'description'),
      dueDate: normalizeOptionalFormText(formData, 'dueDate'),
      priority: String(formData.get('priority') ?? 'medium') as never,
      resolvedAt: resolved ? new Date().toISOString() : null,
    });
  } catch {
    redirect(addSearchParams(dashboardPath, { alertsError: 'alertCreateError' }));
  }

  revalidatePath(dashboardPath);
  redirect(addSearchParams(dashboardPath, { alertsMessage: 'alertCreated' }));
}

export async function resolveAlertAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const alertId = String(formData.get('alertId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);

  try {
    await resolveAlert(farmId, alertId);
  } catch {
    redirect(addSearchParams(dashboardPath, { alertsError: 'alertCreateError' }));
  }

  revalidatePath(dashboardPath);
  redirect(addSearchParams(dashboardPath, { alertsMessage: 'alertResolved' }));
}

export async function generateAutomaticAlertsAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);

  try {
    await generateAutomaticAlertsForFarm(farmId);
  } catch {
    redirect(addSearchParams(dashboardPath, { alertsError: 'alertGenerateError' }));
  }

  revalidatePath(dashboardPath);
  redirect(addSearchParams(dashboardPath, { alertsMessage: 'alertsGenerated' }));
}

export async function markNotificationReadAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);

  try {
    await markNotificationRead(farmId, String(formData.get('notificationId') ?? ''));
  } catch {
    redirect(dashboardPath);
  }

  revalidatePath(dashboardPath);
  redirect(dashboardPath);
}

export async function markAllNotificationsReadAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);

  try {
    await markAllNotificationsRead(farmId);
  } catch {
    redirect(dashboardPath);
  }

  revalidatePath(dashboardPath);
  redirect(dashboardPath);
}

export async function deleteNotificationAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);

  try {
    await deleteNotification(farmId, String(formData.get('notificationId') ?? ''));
  } catch {
    redirect(dashboardPath);
  }

  revalidatePath(dashboardPath);
  redirect(dashboardPath);
}

export async function markNotificationReadInlineAction(input: {
  locale: string;
  farmId: string;
  notificationId: string;
}) {
  try {
    await markNotificationRead(input.farmId, input.notificationId);
    revalidatePath(await getDashboardPath(getLocale(input.locale), input.farmId));
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

export async function markAllNotificationsReadInlineAction(input: {
  locale: string;
  farmId: string;
}) {
  try {
    await markAllNotificationsRead(input.farmId);
    revalidatePath(await getDashboardPath(getLocale(input.locale), input.farmId));
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

export async function deleteNotificationInlineAction(input: {
  locale: string;
  farmId: string;
  notificationId: string;
}) {
  try {
    await deleteNotification(input.farmId, input.notificationId);
    revalidatePath(await getDashboardPath(getLocale(input.locale), input.farmId));
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

export async function getAnimalDetailAction(input: {
  farmId: string;
  animalId: string;
}) {
  return getAnimalDetailForFarm(input.farmId, input.animalId);
}

export async function getAnimalGenealogyAction(input: {
  farmId: string;
  animalId: string;
}) {
  return getAnimalGenealogy(input.farmId, input.animalId);
}

export async function uploadAnimalPhotoAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);
  const animalId = String(formData.get('animalId') ?? '');
  const animalDetailPath = addSearchParams(
    getAnimalDetailReturnPath(locale, farmId, formData, dashboardPath),
    { animalId },
  );
  const file = formData.get('file');

  try {
    await assertCurrentUserCanEditFarmData(farmId);
    if (!(file instanceof File) || file.size === 0) {
      throw new Error('animal_photo_required');
    }

    await uploadAnimalPhoto({ farmId, animalId, file });
  } catch (error) {
    redirect(addSearchParams(animalDetailPath, { animalError: getAnimalPhotoErrorCode(error) }));
  }

  revalidatePath(dashboardPath);
  redirect(addSearchParams(animalDetailPath, { animalMessage: 'photoUploaded' }));
}

function getSelectedAnimalIds(formData: FormData) {
  return String(formData.get('animalIds') ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
}

export async function bulkCreateTreatmentAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);
  const animalIds = getSelectedAnimalIds(formData);

  try {
    if (animalIds.length === 0) {
      throw new Error('animal_selection_required');
    }

    for (const animalId of animalIds) {
      await createTreatment(farmId, {
        animalId,
        type: String(formData.get('type') ?? 'treatment') as never,
        description: String(formData.get('description') ?? ''),
        medicationId: normalizeOptionalFormText(formData, 'medicationId'),
        dosage: normalizeOptionalFormText(formData, 'dosage'),
        treatmentDate: String(formData.get('treatmentDate') ?? ''),
        status: 'completed' as never,
        notes: normalizeOptionalFormText(formData, 'notes'),
      });
    }
  } catch {
    redirect(addSearchParams(dashboardPath, { animalError: 'bulkActionError' }));
  }

  revalidatePath(dashboardPath);
  redirect(addSearchParams(dashboardPath, { animalMessage: 'bulkTreatmentCreated' }));
}

export async function bulkCreateWeightAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);
  const animalIds = getSelectedAnimalIds(formData);
  const weightKg = normalizeOptionalFormNumber(formData, 'weightKg');

  try {
    if (animalIds.length === 0 || !weightKg) {
      throw new Error('animal_selection_required');
    }

    for (const animalId of animalIds) {
      await createWeightRecord(farmId, {
        animalId,
        weightKg,
        weightDate: String(formData.get('weightDate') ?? ''),
        source: String(formData.get('source') ?? 'manual') as never,
        notes: normalizeOptionalFormText(formData, 'notes'),
      });
    }
  } catch {
    redirect(addSearchParams(dashboardPath, { animalError: 'bulkActionError' }));
  }

  revalidatePath(dashboardPath);
  redirect(addSearchParams(dashboardPath, { animalMessage: 'bulkWeightCreated' }));
}

export async function bulkAssignLotAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);
  const animalIds = getSelectedAnimalIds(formData);
  const lotId = normalizeOptionalFormText(formData, 'lotId');
  const operation = String(formData.get('operation') ?? 'add');

  try {
    await assertCurrentUserCanEditFarmData(farmId);
    await assertCurrentUserFeature('lots');
    if (operation === 'move') {
      if (!lotId) {
        throw new Error('lot_not_found');
      }

      await moveAnimalsToLot({
        farmId,
        animalIds,
        lotId,
        joinedAt: normalizeOptionalFormText(formData, 'joinedAt'),
      });
    } else {
      await assignAnimalsToLot({ farmId, animalIds, lotId: lotId ?? null });
    }
  } catch (error) {
    redirect(addSearchParams(dashboardPath, { animalError: getLotErrorCode(error) }));
  }

  revalidatePath(dashboardPath);
  redirect(addSearchParams(dashboardPath, { animalMessage: 'bulkLotAssigned' }));
}

export async function bulkRetireAnimalsAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);
  const animalIds = getSelectedAnimalIds(formData);
  const reason = String(formData.get('reason') ?? '');
  const allowedReasons = ['sold', 'dead', 'slaughtered', 'exported', 'other'];

  try {
    await assertCurrentUserCanEditFarmData(farmId);
    if (animalIds.length === 0 || !allowedReasons.includes(reason)) {
      throw new Error('animal_selection_required');
    }

    const animals = await getAnimalsForFarm(farmId);
    const selectedAnimals = animals.filter((animal) => animalIds.includes(animal.id));
    if (selectedAnimals.length !== animalIds.length || selectedAnimals.some((animal) => animal.status !== 'active')) {
      throw new Error('animal_already_retired');
    }

    const date = String(formData.get('date') ?? '');
    const destination = normalizeOptionalFormText(formData, 'destination');
    const notes = normalizeOptionalFormText(formData, 'notes');

    for (const animalId of animalIds) {
      await retireAnimal({
        farmId,
        animalId,
        reason: reason as never,
        date,
        destination,
        notes,
      });
    }
  } catch {
    redirect(addSearchParams(dashboardPath, { animalError: 'bulkActionError' }));
  }

  revalidatePath(dashboardPath);
  redirect(addSearchParams(dashboardPath, { animalMessage: 'bulkRetired' }));
}

export async function updateAnimalLotsAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);
  const animalId = String(formData.get('animalId') ?? '');
  const animalDetailPath = addSearchParams(
    getAnimalDetailReturnPath(locale, farmId, formData, dashboardPath),
    { animalId },
  );

  try {
    await assertCurrentUserFeature('lots');
    await updateAnimalLotMemberships({
      farmId,
      animalId,
      lotIds: formData.getAll('lotIds').map((value) => String(value)),
    });
  } catch {
    redirect(addSearchParams(animalDetailPath, {
      animalError: 'lotUpdateError',
    }));
  }

  revalidatePath(dashboardPath);
  redirect(addSearchParams(animalDetailPath, {
    animalMessage: 'lotsUpdated',
  }));
}

export async function createAnimalAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);

  try {
    await assertCurrentUserCanEditFarmData(farmId);
    const headersList = await headers();
    await enforceRateLimit({
      action: 'animal.write',
      identifiers: [farmId, getClientIp(headersList)],
    });
    await assertCurrentUserCanCreateAnimals(farmId);
    const lotId = String(formData.get('lotId') ?? '');
    if (lotId) {
      await assertCurrentUserFeature('lots');
    }
    const animal = await createAnimalForFarm({
      farmId,
      lotId,
      earTag: String(formData.get('earTag') ?? ''),
      name: String(formData.get('name') ?? ''),
      sex: String(formData.get('sex') ?? 'unknown'),
      breed: String(formData.get('breed') ?? ''),
      birthDate: String(formData.get('birthDate') ?? ''),
      entryDate: String(formData.get('entryDate') ?? ''),
      status: String(formData.get('status') ?? 'active'),
      origin: String(formData.get('origin') ?? ''),
      motherEarTag: String(formData.get('motherEarTag') ?? ''),
      ixpStatus: String(formData.get('ixpStatus') ?? 'none'),
      ixpDate: String(formData.get('ixpDate') ?? ''),
      notes: String(formData.get('notes') ?? ''),
    });
    if (lotId) {
      await assignAnimalsToLot({
        farmId,
        animalIds: [animal.id],
        lotId,
      });
    }
  } catch (error) {
    redirect(addSearchParams(dashboardPath, { animalError: getAnimalErrorCode(error) }));
  }

  revalidatePath(dashboardPath);
  redirect(addSearchParams(dashboardPath, { animalMessage: 'created' }));
}

export async function updateAnimalAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);
  const returnPath = getAnimalDetailReturnPath(locale, farmId, formData, dashboardPath);

  try {
    const headersList = await headers();
    await enforceRateLimit({
      action: 'animal.write',
      identifiers: [farmId, getClientIp(headersList)],
    });
    const animalId = String(formData.get('animalId') ?? '');
    const formIncludesLot = formData.has('lotId');
    const lotId = formIncludesLot
      ? String(formData.get('lotId') ?? '')
      : (await getAnimalForFarm(farmId, animalId))?.lotId ?? '';
    if (formIncludesLot) {
      await assertCurrentUserFeature('lots');
    }
    await updateAnimal({
      animalId,
      lotId,
      earTag: String(formData.get('earTag') ?? ''),
      name: String(formData.get('name') ?? ''),
      sex: String(formData.get('sex') ?? 'unknown'),
      breed: String(formData.get('breed') ?? ''),
      birthDate: String(formData.get('birthDate') ?? ''),
      entryDate: String(formData.get('entryDate') ?? ''),
      exitDate: String(formData.get('exitDate') ?? ''),
      status: String(formData.get('status') ?? 'active'),
      origin: String(formData.get('origin') ?? ''),
      motherEarTag: String(formData.get('motherEarTag') ?? ''),
      ixpStatus: String(formData.get('ixpStatus') ?? 'none'),
      ixpDate: String(formData.get('ixpDate') ?? ''),
      notes: String(formData.get('notes') ?? ''),
    });
    if (formIncludesLot) {
      await assignAnimalsToLot({
        farmId,
        animalIds: [animalId],
        lotId: lotId || null,
      });
    }
  } catch (error) {
    redirect(addSearchParams(returnPath, { animalError: getAnimalErrorCode(error) }));
  }

  revalidatePath(dashboardPath);
  revalidatePath(localizePath(locale, '/dashboard/animals'));
  redirect(addSearchParams(returnPath, { animalMessage: 'updated' }));
}

export async function updateAnimalInlineAction(formData: FormData) {
  const farmId = String(formData.get('farmId') ?? '').trim();

  try {
    await assertCurrentUserCanEditFarmData(farmId);
    const headersList = await headers();
    await enforceRateLimit({
      action: 'animal.write',
      identifiers: [farmId, getClientIp(headersList)],
    });
    const animalId = String(formData.get('animalId') ?? '').trim();
    const formIncludesLot = formData.has('lotId');
    const lotId = formIncludesLot
      ? String(formData.get('lotId') ?? '')
      : (await getAnimalForFarm(farmId, animalId))?.lotId ?? '';

    if (formIncludesLot) {
      await assertCurrentUserFeature('lots');
    }

    await updateAnimal({
      animalId,
      lotId,
      earTag: String(formData.get('earTag') ?? ''),
      name: String(formData.get('name') ?? ''),
      sex: String(formData.get('sex') ?? 'unknown'),
      breed: String(formData.get('breed') ?? ''),
      birthDate: String(formData.get('birthDate') ?? ''),
      entryDate: String(formData.get('entryDate') ?? ''),
      exitDate: String(formData.get('exitDate') ?? ''),
      status: String(formData.get('status') ?? 'active'),
      origin: String(formData.get('origin') ?? ''),
      motherEarTag: String(formData.get('motherEarTag') ?? ''),
      ixpStatus: String(formData.get('ixpStatus') ?? 'none'),
      ixpDate: String(formData.get('ixpDate') ?? ''),
      notes: String(formData.get('notes') ?? ''),
    });

    return { ok: true as const };
  } catch (error) {
    return { ok: false as const, error: getAnimalErrorCode(error) };
  }
}

export async function setAnimalAncestorAction(input: {
  locale?: string;
  farmId: string;
  childAnimalId: string;
  parentAnimalId?: string | null;
  relationship: AnimalParentRelationship;
}) {
  try {
    const headersList = await headers();
    await enforceRateLimit({
      action: 'animal.write',
      identifiers: [input.farmId, getClientIp(headersList)],
    });
    await setAnimalParentForFarm(input);
    revalidatePath(localizePath(getLocale(input.locale ?? defaultLocale), '/dashboard/animals'));
    return { ok: true as const };
  } catch (error) {
    return { ok: false as const, error: getAnimalErrorCode(error) };
  }
}

export async function trashAnimalAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);

  try {

    await trashAnimal({
      farmId,
      animalId: String(formData.get('animalId') ?? ''),
    });
  } catch (error) {
    redirect(addSearchParams(dashboardPath, { animalError: getAnimalErrorCode(error) }));
  }

  revalidatePath(localizePath(locale, '/dashboard/animals'));
  revalidatePath(localizePath(locale, '/dashboard/settings/trash'));
  redirect(addSearchParams(dashboardPath, { animalMessage: 'trashed' }));
}

export async function restoreAnimalAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const trashPath = addFarmQuery(localizePath(locale, '/dashboard/settings/trash'), farmId);

  try {

    await restoreAnimal(String(formData.get('animalId') ?? ''));
  } catch (error) {
    redirect(addSearchParams(trashPath, { trashError: getAnimalRestoreErrorCode(error) }));
  }

  revalidatePath(localizePath(locale, '/dashboard/animals'));
  revalidatePath(localizePath(locale, '/dashboard/settings/trash'));
  redirect(addSearchParams(trashPath, { trashMessage: 'animalRestored' }));
}

export async function retireAnimalAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);
  const price = normalizeOptionalFormNumber(formData, 'price');

  try {
    await retireAnimal({
      farmId,
      animalId: String(formData.get('animalId') ?? ''),
      reason: String(formData.get('reason') ?? 'other') as never,
      date: String(formData.get('date') ?? ''),
      destination: normalizeOptionalFormText(formData, 'destination'),
      price,
      notes: normalizeOptionalFormText(formData, 'notes'),
    });
  } catch (error) {
    redirect(addSearchParams(dashboardPath, { animalError: getAnimalErrorCode(error) }));
  }

  revalidatePath(dashboardPath);
  redirect(addSearchParams(dashboardPath, { animalMessage: 'retired' }));
}

export async function createLotAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);

  try {
    const headersList = await headers();
    await enforceRateLimit({
      action: 'animal.write',
      identifiers: [farmId, getClientIp(headersList)],
    });
    await assertCurrentUserFeature('lots');
    const lot = await createLotForFarm({
      farmId,
      name: String(formData.get('name') ?? ''),
      purpose: String(formData.get('purpose') ?? 'other'),
      description: String(formData.get('description') ?? ''),
    });
    const animalIds = normalizeLotAnimalIds(formData.get('animalIds'));
    if (animalIds.length > 0) {
      await assignAnimalsToLot({
        farmId,
        animalIds,
        lotId: lot.id,
      });
    }
  } catch (error) {
    redirect(addSearchParams(dashboardPath, { animalError: getLotErrorCode(error) }));
  }

  revalidatePath(dashboardPath);
  redirect(addSearchParams(dashboardPath, { animalMessage: 'lotCreated' }));
}

export async function updateLotAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);

  try {
    await assertCurrentUserCanEditFarmData(farmId);
    await assertCurrentUserFeature('lots');
    await updateLotForFarm({
      farmId,
      lotId: String(formData.get('lotId') ?? ''),
      name: String(formData.get('name') ?? ''),
      purpose: String(formData.get('purpose') ?? 'other'),
      description: String(formData.get('description') ?? ''),
      status: String(formData.get('status') ?? 'active'),
    });
  } catch (error) {
    redirect(addSearchParams(dashboardPath, { animalError: getLotErrorCode(error) }));
  }

  revalidatePath(dashboardPath);
  redirect(addSearchParams(dashboardPath, { animalMessage: 'lotUpdated' }));
}

export async function deleteLotAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);

  try {
    await assertCurrentUserCanEditFarmData(farmId);
    await assertCurrentUserFeature('lots');
    await deleteLotForFarm({
      farmId,
      lotId: String(formData.get('lotId') ?? ''),
    });
  } catch (error) {
    redirect(addSearchParams(dashboardPath, { animalError: getLotErrorCode(error) }));
  }

  revalidatePath(dashboardPath);
  redirect(addSearchParams(dashboardPath, { animalMessage: 'lotDeleted' }));
}

function getPasturesPath(locale: ReturnType<typeof getLocale>, farmId?: string) {
  return addFarmQuery(`${localizePath(locale, '/dashboard')}/pastures`, farmId);
}

function getPastureErrorCode(error: unknown) {
  if (!(error instanceof Error)) return 'saveError';
  return (
    {
      pasture_name_required: 'nameRequired',
      pasture_area_invalid: 'areaInvalid',
      pasture_date_invalid: 'dateInvalid',
      pasture_duplicate: 'duplicate',
      catastro_location_required: 'catastroLocationRequired',
      catastro_reference_required: 'catastroReferenceRequired',
      catastro_not_found: 'catastroNotFound',
      catastro_unavailable: 'catastroUnavailable',
      weather_location_required: 'weatherLocationRequired',
      weather_location_unknown: 'weatherLocationUnknown',
      weather_coordinates_invalid: 'weatherCoordinatesInvalid',
      weather_location_save_failed: 'weatherLocationSaveFailed',
      pasture_not_found: 'pastureNotFound',
      pasture_status_invalid: 'statusInvalid',
      farm_permission_denied: 'permissionDenied',
      pasture_zone_name_required: 'zoneNameRequired',
      pasture_zone_name_too_long: 'zoneNameTooLong',
      pasture_zone_kind_invalid: 'zoneKindInvalid',
      pasture_zone_geometry_invalid: 'zoneGeometryInvalid',
      pasture_zone_parcel_geometry_invalid: 'zoneParcelGeometryInvalid',
      pasture_zone_outside_parcel: 'zoneOutsideParcel',
      pasture_zone_duplicate: 'zoneDuplicate',
      pasture_zone_not_found: 'zoneNotFound',
      pasture_zone_create_failed: 'zoneCreateFailed',
      pasture_zone_batch_invalid: 'zoneBatchInvalid',
      pasture_rest_target_invalid: 'restTargetInvalid',
      rate_limited: 'rateLimited',
    }[error.message] ?? 'saveError'
  );
}

function getOperationsErrorCode(error: unknown) {
  if (!(error instanceof Error)) return 'saveError';
  return ({
    operational_unit_name_required: 'unitNameRequired',
    operational_unit_area_invalid: 'areaInvalid',
    operational_unit_contiguity_required: 'contiguityRequired',
    operational_unit_duplicate: 'unitDuplicate',
    operational_unit_pastures_invalid: 'pasturesInvalid',
    sector_name_required: 'sectorNameRequired',
    sector_area_invalid: 'sectorAreaInvalid',
    sector_duplicate: 'sectorDuplicate',
    occupation_start_invalid: 'dateInvalid',
    occupation_end_invalid: 'dateInvalid',
    occupation_dates_invalid: 'dateOrderInvalid',
    mowing_date_invalid: 'dateInvalid',
    mowing_area_invalid: 'yieldInvalid',
    mowing_cut_invalid: 'cutInvalid',
    mowing_yield_invalid: 'yieldInvalid',
    activity_create_failed: 'activityCreateFailed',
    activity_type_invalid: 'activityTypeInvalid',
    activity_date_invalid: 'activityDateInvalid',
    activity_priority_invalid: 'activityPriorityInvalid',
    incident_category_required: 'incidentCategoryRequired',
    incident_category_invalid: 'incidentCategoryInvalid',
    due_date_invalid: 'dueDateInvalid',
    due_date_before_activity: 'dueDateBeforeActivity',
    activity_task_only_for_incidents: 'activityTaskOnlyForIncidents',
    activity_task_create_failed: 'activityTaskCreateFailed',
    evidence_file_required: 'evidenceFileRequired',
    evidence_file_name_invalid: 'evidenceFileNameInvalid',
    evidence_file_type_invalid: 'evidenceFileTypeInvalid',
    evidence_file_too_large: 'evidenceFileTooLarge',
    evidence_file_count_invalid: 'evidenceFileCountInvalid',
    evidence_total_size_invalid: 'evidenceTotalSizeInvalid',
    evidence_document_count_invalid: 'evidenceDocumentCountInvalid',
    evidence_document_not_found: 'evidenceDocumentNotFound',
    evidence_document_file_missing: 'evidenceDocumentFileMissing',
    evidence_farm_forbidden: 'evidencePermissionDenied',
    rate_limited: 'rateLimited',
  }[error.message] ?? 'saveError');
}

function getOperationsPath(locale: ReturnType<typeof getLocale>, farmId: string) {
  return getPasturesPath(locale, farmId);
}

export async function createOperationalUnitAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const path = getOperationsPath(locale, farmId);
  try {
    await assertCurrentUserCanEditFarmData(farmId);
    await createOperationalUnitForFarm({
      farmId,
      name: String(formData.get('name') ?? ''),
      description: normalizeOptionalFormText(formData, 'description'),
      areaHectares: normalizeOptionalFormText(formData, 'areaHectares'),
      centroidLat: normalizeOptionalFormText(formData, 'centroidLat'),
      centroidLng: normalizeOptionalFormText(formData, 'centroidLng'),
      managementMode: String(formData.get('managementMode') ?? 'operational') as never,
      contiguousConfirmed: formData.get('contiguousConfirmed') === 'on',
      pastureIds: formData.getAll('pastureIds').filter((value): value is string => typeof value === 'string'),
    });
  } catch (error) {
    console.error('[gandeo:operational-unit] create_failed', {
      farmId,
      error: error instanceof Error ? { name: error.name, message: error.message, stack: error.stack } : error,
    });
    redirect(addSearchParams(path, { pastureError: getOperationsErrorCode(error) }));
  }
  revalidatePath(path);
  redirect(addSearchParams(path, { pastureMessage: 'unitCreated' }));
}

export async function createPastureSectorAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const path = getOperationsPath(locale, farmId);
  try {
    await assertCurrentUserCanEditFarmData(farmId);
    await createPastureSectorForFarm({
      farmId,
      operationalUnitId: String(formData.get('operationalUnitId') ?? ''),
      name: String(formData.get('name') ?? ''),
      areaHectares: String(formData.get('areaHectares') ?? ''),
      sectorKind: String(formData.get('sectorKind') ?? 'temporary') as never,
      notes: normalizeOptionalFormText(formData, 'notes'),
    });
  } catch (error) {
    redirect(addSearchParams(path, { pastureError: getOperationsErrorCode(error) }));
  }
  revalidatePath(path);
  redirect(addSearchParams(path, { pastureMessage: 'sectorCreated' }));
}

export async function createGrazingOccupationAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const path = getOperationsPath(locale, farmId);
  try {
    await assertCurrentUserCanEditFarmData(farmId);
    await createGrazingOccupationForFarm({
      farmId,
      operationalUnitId: String(formData.get('operationalUnitId') ?? ''),
      pastureId: normalizeOptionalFormText(formData, 'pastureId'),
      sectorId: normalizeOptionalFormText(formData, 'sectorId'),
      lotId: normalizeOptionalFormText(formData, 'lotId'),
      startedAt: String(formData.get('startedAt') ?? ''),
      endedAt: normalizeOptionalFormText(formData, 'endedAt'),
      status: String(formData.get('status') ?? 'active') as never,
      notes: normalizeOptionalFormText(formData, 'notes'),
    });
  } catch (error) {
    redirect(addSearchParams(path, { pastureError: getOperationsErrorCode(error) }));
  }
  revalidatePath(path);
  redirect(addSearchParams(path, { pastureMessage: 'occupationCreated' }));
}

export async function createCuadernoActivityAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const path = getOperationsPath(locale, farmId);
  try {
    await assertCurrentUserCanEditFarmData(farmId);
    await createCuadernoActivityForFarm(cuadernoActivityFromForm(farmId, formData));
  } catch (error) {
    redirect(addSearchParams(path, { pastureError: getOperationsErrorCode(error) }));
  }
  revalidatePath(path);
  redirect(addSearchParams(path, { pastureMessage: 'activityCreated' }));
}

export async function resolveCuadernoTaskAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const path = getOperationsPath(locale, farmId);
  try {
    await assertCurrentUserCanEditFarmData(farmId);
    await resolveAlert(farmId, String(formData.get('alertId') ?? ''));
  } catch {
    redirect(addSearchParams(path, { pastureError: 'taskResolveError' }));
  }
  revalidatePath(path);
  redirect(addSearchParams(path, { pastureMessage: 'taskResolved' }));
}

export async function createMowingActivityAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const path = getOperationsPath(locale, farmId);
  try {
    await assertCurrentUserCanEditFarmData(farmId);
    await createMowingActivityForFarm({
      farmId,
      operationalUnitId: String(formData.get('operationalUnitId') ?? ''),
      pastureId: normalizeOptionalFormText(formData, 'pastureId'),
      sectorId: normalizeOptionalFormText(formData, 'sectorId'),
      areaHectares: normalizeOptionalFormText(formData, 'areaHectares'),
      isPartial: formData.get('isPartial') === 'on',
      plannedDate: normalizeOptionalFormText(formData, 'plannedDate'),
      completedDate: normalizeOptionalFormText(formData, 'completedDate'),
      status: String(formData.get('status') ?? 'planned') as never,
      cutNumber: normalizeOptionalFormText(formData, 'cutNumber'),
      cutDate: normalizeOptionalFormText(formData, 'cutDate'),
      estimatedYieldKg: normalizeOptionalFormText(formData, 'estimatedYieldKg'),
      actualYieldKg: normalizeOptionalFormText(formData, 'actualYieldKg'),
      destination: normalizeOptionalFormText(formData, 'destination'),
      weatherNotes: normalizeOptionalFormText(formData, 'weatherNotes'),
      qualityNotes: normalizeOptionalFormText(formData, 'qualityNotes'),
      notes: normalizeOptionalFormText(formData, 'notes'),
    });
  } catch (error) {
    redirect(addSearchParams(path, { pastureError: getOperationsErrorCode(error) }));
  }
  revalidatePath(path);
  redirect(addSearchParams(path, { pastureMessage: 'mowingCreated' }));
}

export async function updatePastureRestSettingsAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const pasturesPath = getPasturesPath(locale, farmId);

  try {
    await assertCurrentUserCanEditFarmData(farmId);
    await assertCurrentUserFeature('pastures');
    await savePastureRestSettingsForFarm({ farmId, targetDays: Number(formData.get('targetDays') ?? '') });
  } catch (error) {
    redirect(addSearchParams(pasturesPath, { pastureError: getPastureErrorCode(error) }));
  }

  revalidatePath(pasturesPath);
  redirect(addSearchParams(pasturesPath, { pastureMessage: 'restSettingsUpdated' }));
}

export async function lookupPastureCadastreAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const pasturesPath = getPasturesPath(locale, farmId);
  let draftToken = '';

  try {
    await assertCurrentUserFeature('pastures');
    const draft = await lookupPastureInCadastre({
      province: normalizeOptionalFormText(formData, 'province'),
      municipality: normalizeOptionalFormText(formData, 'municipality'),
      cadastralReference: normalizeOptionalFormText(formData, 'cadastralReference'),
      polygon: normalizeOptionalFormText(formData, 'polygon'),
      parcel: normalizeOptionalFormText(formData, 'parcel'),
    });
    draftToken = encodePastureCadastreDraft(draft);
  } catch (error) {
    redirect(addSearchParams(pasturesPath, { pastureError: getPastureErrorCode(error) }));
  }

  if (!draftToken) {
    redirect(addSearchParams(pasturesPath, { pastureError: 'catastroNotFound' }));
  }

  redirect(addSearchParams(pasturesPath, { cadastreDraft: draftToken }));
}

export async function createPastureAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const pasturesPath = getPasturesPath(locale, farmId);

  try {
    await assertCurrentUserFeature('pastures');
    await createPastureForFarm({
      farmId,
      name: String(formData.get('name') ?? ''),
      areaHectares: normalizeOptionalFormText(formData, 'areaHectares'),
      cadastralReference: normalizeOptionalFormText(formData, 'cadastralReference'),
      province: normalizeOptionalFormText(formData, 'province'),
      municipality: normalizeOptionalFormText(formData, 'municipality'),
      polygon: normalizeOptionalFormText(formData, 'polygon'),
      parcel: normalizeOptionalFormText(formData, 'parcel'),
      placeName: normalizeOptionalFormText(formData, 'placeName'),
      centroidLat: normalizeOptionalFormText(formData, 'centroidLat'),
      centroidLng: normalizeOptionalFormText(formData, 'centroidLng'),
      source: String(formData.get('source') ?? 'manual') as never,
      accessNotes: normalizeOptionalFormText(formData, 'accessNotes'),
      waterNotes: normalizeOptionalFormText(formData, 'waterNotes'),
      fencingStatus: normalizeOptionalFormText(formData, 'fencingStatus') as never,
      pastureStatus: normalizeOptionalFormText(formData, 'pastureStatus') as never,
      lastReviewedAt: normalizeOptionalFormText(formData, 'lastReviewedAt'),
      notes: normalizeOptionalFormText(formData, 'notes'),
      boundaryGeojson: parsePastureBoundary(formData),
    });
  } catch (error) {
    redirect(addSearchParams(pasturesPath, { pastureError: getPastureErrorCode(error) }));
  }

  revalidatePath(pasturesPath);
  redirect(addSearchParams(pasturesPath, { pastureMessage: 'created' }));
}

export async function updatePastureSurfaceAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const pasturesPath = getPasturesPath(locale, farmId);
  try {
    await assertCurrentUserFeature('pastures');
    await updatePastureSurfaceForFarm({ farmId, pastureId: String(formData.get('pastureId') ?? ''), areaHectares: normalizeOptionalFormText(formData, 'areaHectares'), boundaryGeojson: parsePastureBoundary(formData), automaticArea: formData.get('automaticArea') === 'true' });
  } catch (error) {
    redirect(addSearchParams(pasturesPath, { pastureError: getPastureErrorCode(error) }));
  }
  revalidatePath(pasturesPath);
  redirect(pasturesPath);
}

export async function updatePastureStatusAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const pasturesPath = getPasturesPath(locale, farmId);

  try {
    await assertCurrentUserCanEditFarmData(farmId);
    await assertCurrentUserFeature('pastures');
    await updatePastureStatusForFarm({
      farmId,
      pastureId: String(formData.get('pastureId') ?? ''),
      pastureStatus: String(formData.get('pastureStatus') ?? ''),
    });
  } catch (error) {
    redirect(addSearchParams(pasturesPath, { pastureError: getPastureErrorCode(error) }));
  }

  revalidatePath(pasturesPath);
  redirect(addSearchParams(pasturesPath, { pastureMessage: 'statusUpdated' }));
}

export async function deletePastureAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const pasturesPath = getPasturesPath(locale, farmId);

  try {
    await assertCurrentUserCanDeleteFarmData(farmId);
    await assertCurrentUserFeature('pastures');
    await deletePastureForFarm({
      farmId,
      pastureId: String(formData.get('pastureId') ?? ''),
    });
  } catch (error) {
    redirect(addSearchParams(pasturesPath, { pastureError: getPastureErrorCode(error) }));
  }

  revalidatePath(pasturesPath);
  redirect(addSearchParams(pasturesPath, { pastureMessage: 'deleted' }));
}

export async function assignPastureLotAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const pasturesPath = getPasturesPath(locale, farmId);

  try {
    await assertCurrentUserFeature('pastures');
    await assignLotToPasture({
      farmId,
      pastureId: String(formData.get('pastureId') ?? ''),
      lotId: String(formData.get('lotId') ?? ''),
      startDate: String(formData.get('startDate') ?? ''),
      notes: normalizeOptionalFormText(formData, 'notes'),
    });
  } catch (error) {
    redirect(addSearchParams(pasturesPath, { pastureError: getPastureErrorCode(error) }));
  }

  revalidatePath(pasturesPath);
  redirect(addSearchParams(pasturesPath, { pastureMessage: 'rotationCreated' }));
}

function parsePastureZoneBoundary(formData: FormData) {
  const raw = String(formData.get('boundaryGeojson') ?? '').trim();
  if (!raw) throw new Error('pasture_zone_geometry_invalid');
  try {
    return JSON.parse(raw) as PastureZonePolygon;
  } catch {
    throw new Error('pasture_zone_geometry_invalid');
  }
}

function parsePastureBoundary(formData: FormData) {
  const raw = String(formData.get('boundaryGeojson') ?? '').trim();
  if (!raw) return null;
  try {
    return JSON.parse(raw) as PastureZonePolygon;
  } catch {
    throw new Error('pasture_zone_geometry_invalid');
  }
}

function parsePastureZoneBatch(formData: FormData) {
  const rawBoundaries = String(formData.get('boundariesGeojson') ?? '').trim();
  const rawNames = String(formData.get('zoneNames') ?? '').trim();
  if (!rawBoundaries || !rawNames) throw new Error('pasture_zone_batch_invalid');
  try {
    const boundaries = JSON.parse(rawBoundaries) as PastureZonePolygon[];
    const names = JSON.parse(rawNames) as string[];
    if (!Array.isArray(boundaries) || !Array.isArray(names) || boundaries.length !== names.length) throw new Error('invalid_batch');
    return { boundaries, names };
  } catch {
    throw new Error('pasture_zone_batch_invalid');
  }
}

export async function createPastureZoneAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const pastureId = String(formData.get('pastureId') ?? '');
  const pasturesPath = getPasturesPath(locale, farmId);

  try {
    await assertCurrentUserCanEditFarmData(farmId);
    await assertCurrentUserFeature('pastures');
    await createPastureZoneForFarm({
      farmId,
      pastureId,
      name: String(formData.get('name') ?? ''),
      kind: String(formData.get('kind') ?? 'grazing') as PastureZoneKind,
      boundaryGeojson: parsePastureZoneBoundary(formData),
      notes: normalizeOptionalFormText(formData, 'notes'),
    });
  } catch (error) {
    redirect(addSearchParams(pasturesPath, { pastureError: getPastureErrorCode(error) }));
  }

  revalidatePath(pasturesPath);
  redirect(addSearchParams(pasturesPath, { pastureMessage: 'zoneCreated' }));
}

export async function createPastureZonesAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const pastureId = String(formData.get('pastureId') ?? '');
  const pasturesPath = getPasturesPath(locale, farmId);

  try {
    await assertCurrentUserCanEditFarmData(farmId);
    await assertCurrentUserFeature('pastures');
    const { boundaries, names } = parsePastureZoneBatch(formData);
    await createPastureZonesBatchForFarm({
      farmId,
      pastureId,
      zones: boundaries.map((boundary, index) => ({
        name: names[index],
        kind: String(formData.get('kind') ?? 'grazing') as PastureZoneKind,
        boundaryGeojson: boundary,
        notes: normalizeOptionalFormText(formData, 'notes'),
      })),
    });
  } catch (error) {
    redirect(addSearchParams(pasturesPath, { pastureError: getPastureErrorCode(error) }));
  }

  revalidatePath(pasturesPath);
  redirect(addSearchParams(pasturesPath, { pastureMessage: 'zonesCreated' }));
}

export async function updatePastureZoneAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const pastureId = String(formData.get('pastureId') ?? '');
  const pasturesPath = getPasturesPath(locale, farmId);

  try {
    await assertCurrentUserCanEditFarmData(farmId);
    await assertCurrentUserFeature('pastures');
    await updatePastureZoneForFarm({
      farmId,
      pastureId,
      zoneId: String(formData.get('zoneId') ?? ''),
      name: String(formData.get('name') ?? ''),
      kind: String(formData.get('kind') ?? 'grazing') as PastureZoneKind,
      boundaryGeojson: parsePastureZoneBoundary(formData),
      notes: normalizeOptionalFormText(formData, 'notes'),
    });
  } catch (error) {
    redirect(addSearchParams(pasturesPath, { pastureError: getPastureErrorCode(error) }));
  }

  revalidatePath(pasturesPath);
  redirect(addSearchParams(pasturesPath, { pastureMessage: 'zoneUpdated' }));
}

export async function deletePastureZoneAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const pastureId = String(formData.get('pastureId') ?? '');
  const pasturesPath = getPasturesPath(locale, farmId);

  try {
    await assertCurrentUserCanEditFarmData(farmId);
    await assertCurrentUserFeature('pastures');
    await deletePastureZoneForFarm({
      farmId,
      pastureId,
      zoneId: String(formData.get('zoneId') ?? ''),
    });
  } catch (error) {
    redirect(addSearchParams(pasturesPath, { pastureError: getPastureErrorCode(error) }));
  }

  revalidatePath(pasturesPath);
  redirect(addSearchParams(pasturesPath, { pastureMessage: 'zoneDeleted' }));
}

export async function configureWeatherLocationAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const pasturesPath = getPasturesPath(locale, farmId);

  try {
    await assertCurrentUserCanEditFarmData(farmId);
    await saveWeatherLocationForFarm({
      farmId,
      locationId: String(formData.get('locationId') ?? ''),
      locationLabel: normalizeOptionalFormText(formData, 'locationLabel'),
      latitude: normalizeOptionalFormNumber(formData, 'latitude'),
      longitude: normalizeOptionalFormNumber(formData, 'longitude'),
    });
  } catch (error) {
    redirect(addSearchParams(pasturesPath, { pastureError: getPastureErrorCode(error) }));
  }

  revalidatePath(pasturesPath);
  redirect(addSearchParams(pasturesPath, { pastureMessage: 'weatherLocationSaved' }));
}

export async function importAnimalsCsvAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);
  const file = formData.get('file');
  let imported = 0;

  try {
    const headersList = await headers();
    await enforceRateLimit({
      action: 'animal.write',
      identifiers: [farmId, getClientIp(headersList)],
    });

    if (!(file instanceof File) || file.size === 0) {
      throw new Error('animal_import_file_required');
    }

    if (!isSupportedAnimalFile(file.name)) {
      throw new Error('animal_import_file_type');
    }

    const parsed = await parseAnimalFile(await file.arrayBuffer(), file.name);
    if (!parsed.recognized || parsed.rows.length === 0) {
      throw new Error('animal_import_empty');
    }
    const validRows = parsed.rows.filter((row) => row.valid);
    const potentialNewAnimals = validRows.length;

    await assertCurrentUserCanCreateAnimals(farmId, potentialNewAnimals);

    for (const row of validRows) {
      try {
        await createAnimalForFarm({
          farmId,
          earTag: row.earTag, name: row.name, sex: row.sex, breed: row.breed,
          birthDate: row.birthDate, entryDate: row.entryDate, status: row.status,
          origin: row.origin, motherEarTag: row.motherEarTag, notes: row.notes,
        });
        imported += 1;
      } catch (error) {
        if (
          error instanceof Error &&
          [
            'animal_ear_tag_duplicate',
            'animal_birth_date_invalid',
            'animal_entry_date_invalid',
          ].includes(error.message)
        ) {
          continue;
        }

        throw error;
      }
    }
  } catch (error) {
    const code =
      error instanceof Error &&
      ['animal_import_file_required', 'animal_import_empty', 'animal_import_file_type'].includes(error.message)
        ? error.message
        : getAnimalErrorCode(error);
    redirect(addSearchParams(dashboardPath, { animalError: code }));
  }

  revalidatePath(dashboardPath);
  redirect(addSearchParams(dashboardPath, {
    animalMessage: 'imported',
    animalImported: imported,
  }));
}

export async function saveDocumentMetadata(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const documentId = String(formData.get('documentId') ?? '');
  const farmId = String(formData.get('farmId') ?? '');
  const detailPath = getDocumentDetailPath(locale, documentId, farmId);
  const dashboardPath = await getDashboardPath(locale, farmId);

  try {
    await updateDocumentMetadata(documentId, {
      title: String(formData.get('title') ?? ''),
      documentType: String(formData.get('documentType') ?? 'unknown'),
      status: String(formData.get('status') ?? 'received'),
      documentDate: String(formData.get('documentDate') ?? ''),
      supplierName: String(formData.get('supplierName') ?? ''),
      customerName: String(formData.get('customerName') ?? ''),
      invoiceNumber: String(formData.get('invoiceNumber') ?? ''),
      totalAmount: String(formData.get('totalAmount') ?? ''),
      currency: String(formData.get('currency') ?? 'EUR'),
      notes: String(formData.get('notes') ?? ''),
    });
  } catch {
    redirect(addSearchParams(detailPath, { documentError: 'saveError' }));
  }

  revalidatePath(dashboardPath);
  revalidatePath(detailPath);
  redirect(addSearchParams(detailPath, { documentMessage: 'saved' }));
}

export async function analyzeDocument(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const documentId = String(formData.get('documentId') ?? '');
  const farmId = String(formData.get('farmId') ?? '');
  const detailPath = getDocumentDetailPath(locale, documentId, farmId);
  let userIdForAnalysis: string | null = null;
  let userEmailForAnalysis: string | null = null;

  try {
    const supabase = await createClient();
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) throw new Error('billing_user_required');
    userIdForAnalysis = user.id;
    userEmailForAnalysis = user.email ?? null;
    const headersList = await headers();
    await enforceRateLimit({
      action: 'document.analyze',
      identifiers: [user.id, getClientIp(headersList)],
    });
    await runDocumentAnalysis(documentId, user.id);
  } catch (error) {
    if (userIdForAnalysis) {
      await reportDocumentAnalysisFailure(
        documentId,
        userIdForAnalysis,
        error,
        userEmailForAnalysis,
      );
    }
    redirect(addSearchParams(detailPath, { aiError: getAnalysisErrorCode(error) }));
  }

  revalidatePath(detailPath);
  redirect(addSearchParams(detailPath, { aiMessage: 'analysisCreated' }));
}

export async function analyzeDocumentForReview(documentId: string) {
  let userIdForAnalysis: string | null = null;
  let userEmailForAnalysis: string | null = null;

  try {
    const supabase = await createClient();
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) throw new Error('billing_user_required');
    userIdForAnalysis = user.id;
    userEmailForAnalysis = user.email ?? null;
    const headersList = await headers();
    await enforceRateLimit({
      action: 'document.analyze',
      identifiers: [user.id, getClientIp(headersList)],
    });
    await runDocumentAnalysis(documentId, user.id);
  } catch (error) {
    if (userIdForAnalysis) {
      await reportDocumentAnalysisFailure(
        documentId,
        userIdForAnalysis,
        error,
        userEmailForAnalysis,
      );
    }
    return {
      ok: false,
      error: getAnalysisErrorCode(error),
    };
  }

  revalidatePath('/es/dashboard');
  revalidatePath('/gl/dashboard');

  return {
    ok: true,
    error: null,
  };
}

export async function saveDocumentForLater(documentId: string) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) throw new Error('billing_user_required');

    const document = await getDocumentDetail(documentId);
    if (!document) throw new Error('document_not_found');

    await assertCurrentUserCanEditFarmData(document.farmId);
    await recordAuditEvent({
      farmId: document.farmId,
      actorUserId: user.id,
      action: 'document.analysis_deferred',
      entityType: 'document',
      entityId: document.id,
      metadata: {
        status: document.status,
        originalFilePreserved: document.files.length > 0,
      },
    });

    revalidatePath('/es/dashboard');
    revalidatePath('/gl/dashboard');

    return { ok: true, error: null };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'save_error',
    };
  }
}

export async function confirmExtractionDraft(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const documentId = String(formData.get('documentId') ?? '');
  const extractionId = String(formData.get('extractionId') ?? '');
  const farmId = String(formData.get('farmId') ?? '');
  const detailPath = getDocumentDetailPath(locale, documentId, farmId);
  const dashboardPath = await getDashboardPath(locale, farmId);

  try {
    await assertCurrentUserCanEditFarmData(farmId);
    const decisionByActionId = new Map<string, TreatmentImportDecision>();
    const weightDecisionByActionId = new Map<string, WeightImportDecision>();

    for (const [name, value] of formData.entries()) {
      const fieldValue = String(value);

      if (name.startsWith('treatmentDecision:')) {
        const actionId = name.slice('treatmentDecision:'.length);
        if (!actionId || !['existing', 'create', 'discard'].includes(fieldValue)) {
          continue;
        }
        const decision = fieldValue as TreatmentImportDecision['decision'];
        decisionByActionId.set(actionId, {
          ...(decisionByActionId.get(actionId) ?? { actionId, decision }),
          actionId,
          decision,
        });
      } else if (name.startsWith('treatmentAnimal:')) {
        const actionId = name.slice('treatmentAnimal:'.length);
        decisionByActionId.set(actionId, {
          ...(decisionByActionId.get(actionId) ?? {
            actionId,
            decision: 'existing',
          }),
          animalId: fieldValue,
        });
      } else if (name.startsWith('treatmentEarTag:')) {
        const actionId = name.slice('treatmentEarTag:'.length);
        decisionByActionId.set(actionId, {
          ...(decisionByActionId.get(actionId) ?? {
            actionId,
            decision: 'create',
          }),
          correctedEarTag: fieldValue,
        });
      } else if (name.startsWith('weightDecision:')) {
        const actionId = name.slice('weightDecision:'.length);
        if (!actionId || !['existing', 'discard'].includes(fieldValue)) {
          continue;
        }
        weightDecisionByActionId.set(actionId, {
          ...(weightDecisionByActionId.get(actionId) ?? {
            actionId,
            decision: fieldValue as WeightImportDecision['decision'],
          }),
          actionId,
          decision: fieldValue as WeightImportDecision['decision'],
        });
      } else if (name.startsWith('weightAnimal:')) {
        const actionId = name.slice('weightAnimal:'.length);
        weightDecisionByActionId.set(actionId, {
          ...(weightDecisionByActionId.get(actionId) ?? {
            actionId,
            decision: 'existing',
          }),
          animalId: fieldValue,
        });
      }
    }

    const importResult = await confirmTreatmentImport({
      farmId,
      documentId,
      extractionId,
      decisions: [...decisionByActionId.values()],
    });
    const weightImportResult = await confirmWeightImport({
      farmId,
      documentId,
      extractionId,
      decisions: [...weightDecisionByActionId.values()],
    });

    if (
      importResult.results.some((result) => result.status === 'rejected')
      || weightImportResult.results.some((result) => result.status === 'rejected')
    ) {
      throw new Error('document_import_partial');
    }

    await confirmDocumentExtraction(extractionId, {
      document_type: String(formData.get('documentType') ?? 'unknown'),
      document_date: String(formData.get('documentDate') ?? ''),
      supplier_name: String(formData.get('supplierName') ?? ''),
      customer_name: String(formData.get('customerName') ?? ''),
      invoice_number: String(formData.get('invoiceNumber') ?? ''),
      base_amount: formData.get('baseAmount') ? String(formData.get('baseAmount')) : null,
      tax_amount: formData.get('taxAmount') ? String(formData.get('taxAmount')) : null,
      tax_percentage: formData.get('taxPercentage') ? String(formData.get('taxPercentage')) : null,
      total_amount: String(formData.get('totalAmount') ?? ''),
      currency: String(formData.get('currency') ?? 'EUR'),
      title_suggestion: String(formData.get('titleSuggestion') ?? ''),
      notes_suggestion: String(formData.get('notesSuggestion') ?? ''),
      confidence: String(formData.get('confidence') ?? ''),
      warnings: String(formData.get('warnings') ?? '')
        .split('\n')
        .map((warning) => warning.trim())
        .filter(Boolean),
    });

    const animalsJson = formData.getAll('import_animals').map(String);
    const medicationsJson = formData.getAll('import_medications').map(String);
    const lotsJson = formData.getAll('import_lots').map(String);
    const lotAssignmentsJson = formData.getAll('import_lot_assignments').map(String);

    // Importar animales
    for (const animalJson of animalsJson) {
      try {
        const animal = JSON.parse(animalJson);
        await createAnimalForFarm({
          farmId,
          earTag: animal.earTag,
          sex: animal.sex !== 'unknown' ? animal.sex : undefined,
          birthDate: animal.birthDate || undefined,
          breed: animal.breed || undefined,
          origin: animal.origin || undefined,
        });
      } catch (error) {
        // Ignorar duplicados (animal_ear_tag_duplicate)
        console.warn('Failed to import animal from extraction', error);
      }
    }

    // Importar medicamentos
    for (const medJson of medicationsJson) {
      try {
        const med = JSON.parse(medJson);
        await createMedication(farmId, {
          name: med.name,
          activeIngredient: med.activeIngredient || undefined,
          withdrawalDaysMeat: med.withdrawalDaysMeat ?? undefined,
          withdrawalDaysMilk: med.withdrawalDaysMilk ?? undefined,
          unit: med.unit || undefined,
        });
      } catch (error) {
        console.warn('Failed to import medication from extraction', error);
      }
    }

    if (lotsJson.length > 0 || lotAssignmentsJson.length > 0) {
      try {
        await assertCurrentUserFeature('lots');
        const lotsByName = new Map(
          (await getLotsForFarm(farmId)).map((lot) => [lot.name.trim().toLocaleLowerCase(), lot]),
        );

        for (const lotJson of lotsJson) {
          const lot = JSON.parse(lotJson);
          const key = String(lot.name ?? '').trim().toLocaleLowerCase();

          if (!key || lotsByName.has(key)) {
            continue;
          }

          const createdLot = await createLotForFarm({
            farmId,
            name: lot.name,
            purpose: lot.purpose,
            description: lot.description,
          });
          lotsByName.set(key, createdLot);
        }

        const animalsByEarTag = new Map(
          (await getAnimalsForFarm(farmId)).filter((animal) => animal.earTag).map((animal) => [animal.earTag!.trim().toUpperCase(), animal]),
        );

        for (const assignmentJson of lotAssignmentsJson) {
          const assignment = JSON.parse(assignmentJson);
          const animal = animalsByEarTag.get(String(assignment.earTag ?? '').trim().toUpperCase());
          const lot = lotsByName.get(String(assignment.lotName ?? '').trim().toLocaleLowerCase());

          if (!animal || !lot) {
            continue;
          }

          await assignAnimalsToLot({
            farmId,
            animalIds: [animal.id],
            lotId: lot.id,
            joinedAt: assignment.assignedDate
              ? `${assignment.assignedDate}T00:00:00.000Z`
              : undefined,
          });
        }
      } catch (error) {
        console.warn('Failed to import lots from extraction', error);
      }
    }


  } catch (error) {
    redirect(addSearchParams(detailPath, {
      aiError:
        error instanceof Error && error.message === 'document_import_partial'
          ? 'partialImport'
          : 'confirmError',
    }));
  }

  const transactionDefaults = await getDocumentTransactionDefaults(documentId);
  const needsTransactionReview = Boolean(
    transactionDefaults?.isConfirmed
      && transactionDefaults.totalAmount
      && Number(transactionDefaults.totalAmount) > 0
      && ['invoice_purchase', 'invoice_sale'].includes(transactionDefaults.documentType),
  );

  revalidatePath(dashboardPath);

  if (needsTransactionReview) {
    revalidatePath(detailPath);
    redirect(addSearchParams(detailPath, { aiMessage: 'confirmed' }));
  }

  const toolsPath = getDocumentToolsPath(locale, farmId);
  revalidatePath(toolsPath.split('#')[0]);
  redirect(addSearchParams(toolsPath, { documentMessage: 'confirmed' }));
}

export async function rejectExtractionDraft(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const documentId = String(formData.get('documentId') ?? '');
  const extractionId = String(formData.get('extractionId') ?? '');
  const farmId = String(formData.get('farmId') ?? '');
  const detailPath = getDocumentDetailPath(locale, documentId, farmId);

  try {
    await rejectDocumentExtraction(extractionId);
  } catch {
    redirect(addSearchParams(detailPath, { aiError: 'rejectError' }));
  }

  revalidatePath(detailPath);
  redirect(addSearchParams(detailPath, { aiMessage: 'rejected' }));
}

export async function createTransactionFromDocumentAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const documentId = String(formData.get('documentId') ?? '');
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);
  const detailPath = getDocumentDetailPath(locale, documentId, farmId);

  try {
    await createTransactionFromDocument({
      documentId,
      type: String(formData.get('type') ?? 'expense'),
      date: String(formData.get('date') ?? ''),
      description: String(formData.get('description') ?? ''),
      category: String(formData.get('category') ?? 'other'),
      contactName: String(formData.get('contactName') ?? ''),
      baseAmount: formData.get('baseAmount') ? String(formData.get('baseAmount')) : null,
      taxAmount: formData.get('taxAmount') ? String(formData.get('taxAmount')) : null,
      taxPercentage: formData.get('taxPercentage') ? Number(formData.get('taxPercentage')) : null,
      totalAmount: String(formData.get('totalAmount') ?? ''),
      currency: String(formData.get('currency') ?? 'EUR'),
      notes: String(formData.get('notes') ?? ''),
    });
  } catch (error) {
    const errorCode =
      error instanceof Error
        ? {
            document_not_confirmed: 'documentNotConfirmed',
            transaction_amount_required: 'invalidDocumentAmount',
            transaction_amount_invalid: 'invalidDocumentAmount',
            transaction_already_exists: 'transactionDuplicate',
            transaction_permission_denied: 'permissionDenied',
            contact_create_failed: 'contactCreateError',
            transaction_create_failed: 'transactionCreateError',
            transaction_description_required: 'reviewBeforeSave',
            transaction_currency_invalid: 'reviewBeforeSave',
            transaction_date_invalid: 'reviewBeforeSave',
            transaction_animal_permission_denied: 'permissionDenied',
          }[error.message] ?? 'transactionCreateError'
        : 'transactionCreateError';
    redirect(addSearchParams(detailPath, { transactionError: errorCode }));
  }

  revalidatePath(dashboardPath);
  revalidatePath(detailPath);
  const toolsPath = getDocumentToolsPath(locale, farmId);
  revalidatePath(toolsPath.split('#')[0]);
  redirect(addSearchParams(toolsPath, { documentMessage: 'confirmed' }));
}

export async function createManualTransactionAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);
  const returnPath = getAnimalDetailReturnPath(locale, farmId, formData, dashboardPath);

  try {
    await assertCurrentUserCanEditFarmData(farmId);
    const headersList = await headers();
    await enforceRateLimit({
      action: 'transaction.create',
      identifiers: [farmId, getClientIp(headersList)],
    });
    const transaction = await createManualTransactionForFarm({
      farmId,
      type: String(formData.get('type') ?? 'expense'),
      date: String(formData.get('date') ?? ''),
      description: String(formData.get('description') ?? ''),
      category: String(formData.get('category') ?? 'other'),
      baseAmount: normalizeOptionalFormText(formData, 'baseAmount'),
      taxAmount: normalizeOptionalFormText(formData, 'taxAmount'),
      taxPercentage: normalizeOptionalFormNumber(formData, 'taxPercentage'),
      totalAmount: String(formData.get('totalAmount') ?? ''),
      currency: String(formData.get('currency') ?? 'EUR'),
      notes: String(formData.get('notes') ?? ''),
    });
    const animalId = normalizeOptionalFormText(formData, 'animalId');
    if (animalId) {
      await setTransactionAnimals({ transactionId: transaction.id, animalIds: [animalId] });
    }
  } catch {
    redirect(addSearchParams(returnPath, { transactionMessage: 'transactionCreateError' }));
  }

  revalidatePath(dashboardPath);
  redirect(addSearchParams(returnPath, { transactionMessage: 'transactionCreated' }));
}

export async function setTransactionAnimalsAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);
  const transactionId = String(formData.get('transactionId') ?? '');

  try {
    const headersList = await headers();
    await enforceRateLimit({
      action: 'transaction.allocate_animals',
      identifiers: [transactionId, getClientIp(headersList)],
    });
    await setTransactionAnimals({
      transactionId,
      animalIds: formData.getAll('animalIds').map(String),
    });
  } catch {
    redirect(addSearchParams(dashboardPath, { transactionMessage: 'animalAllocationError' }));
  }

  revalidatePath(dashboardPath);
  redirect(addSearchParams(dashboardPath, { transactionMessage: 'animalAllocationSaved' }));
}

export async function updateTransactionAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);
  const returnPath = getAnimalDetailReturnPath(locale, farmId, formData, dashboardPath);

  try {
    await updateTransaction(String(formData.get('transactionId') ?? ''), {
      type: String(formData.get('type') ?? 'expense'),
      contactId: normalizeOptionalFormText(formData, 'contactId') ?? null,
      status: String(formData.get('status') ?? 'confirmed'),
      date: String(formData.get('date') ?? ''),
      description: String(formData.get('description') ?? ''),
      category: String(formData.get('category') ?? 'other'),
      baseAmount: normalizeOptionalFormText(formData, 'baseAmount'),
      taxAmount: normalizeOptionalFormText(formData, 'taxAmount'),
      taxPercentage: normalizeOptionalFormNumber(formData, 'taxPercentage'),
      totalAmount: String(formData.get('totalAmount') ?? ''),
      currency: String(formData.get('currency') ?? 'EUR'),
      notes: String(formData.get('notes') ?? ''),
    });
  } catch {
    redirect(addSearchParams(returnPath, { transactionMessage: 'transactionUpdateError' }));
  }

  revalidatePath(dashboardPath);
  redirect(addSearchParams(returnPath, { transactionMessage: 'transactionUpdated' }));
}

export async function deleteTransactionAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);

  try {
    await deleteTransaction(String(formData.get('transactionId') ?? ''));
  } catch {
    redirect(addSearchParams(dashboardPath, { transactionMessage: 'transactionDeleteError' }));
  }

  revalidatePath(dashboardPath);
  redirect(addSearchParams(dashboardPath, { transactionMessage: 'transactionDeleted' }));
}

function getProductionCostErrorCode(error: unknown) {
  if (!(error instanceof Error)) return 'generic';
  return {
    production_cost_amount_invalid: 'amountInvalid',
    production_cost_category_invalid: 'categoryInvalid',
    production_cost_date_invalid: 'dateInvalid',
    production_cost_description_required: 'descriptionRequired',
    production_cost_quality_invalid: 'qualityInvalid',
    production_cost_year_invalid: 'yearInvalid',
    farm_permission_denied: 'permissionDenied',
  }[error.message] ?? 'generic';
}

export async function saveProductionCostProfileAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const periodYear = String(formData.get('periodYear') ?? new Date().getFullYear());
  const path = getProductionCostsPath(locale, farmId, periodYear);

  try {
    await assertCurrentUserCanEditFarmData(farmId);
    const headersList = await headers();
    await enforceRateLimit({
      action: 'production_cost.profile.save',
      identifiers: [farmId, getClientIp(headersList)],
    });
    await upsertProductionCostProfile({
      farmId,
      periodYear,
      ownerCount: normalizeOptionalFormNumber(formData, 'ownerCount'),
      workerCount: normalizeOptionalFormNumber(formData, 'workerCount'),
      usableAgriculturalAreaHa: normalizeOptionalFormNumber(formData, 'usableAgriculturalAreaHa'),
      investmentAmount: normalizeOptionalFormNumber(formData, 'investmentAmount'),
      productionAnimals: normalizeOptionalFormNumber(formData, 'productionAnimals'),
      productionLots: normalizeOptionalFormNumber(formData, 'productionLots'),
      liveWeightKg: normalizeOptionalFormNumber(formData, 'liveWeightKg'),
      carcassWeightKg: normalizeOptionalFormNumber(formData, 'carcassWeightKg'),
      inputQuality: normalizeOptionalFormText(formData, 'inputQuality'),
      notes: normalizeOptionalFormText(formData, 'notes'),
    });
  } catch (error) {
    redirect(addSearchParams(path, { productionCostError: getProductionCostErrorCode(error) }));
  }

  revalidatePath(path);
  redirect(addSearchParams(path, { productionCostMessage: 'profileSaved' }));
}

export async function createProductionCostEntryAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const periodYear = String(formData.get('periodYear') ?? new Date().getFullYear());
  const path = getProductionCostsPath(locale, farmId, periodYear);

  try {
    await assertCurrentUserCanEditFarmData(farmId);
    const headersList = await headers();
    await enforceRateLimit({
      action: 'production_cost.entry.create',
      identifiers: [farmId, getClientIp(headersList)],
    });
    await createProductionCostEntry({
      farmId,
      periodYear,
      category: String(formData.get('category') ?? 'other'),
      description: String(formData.get('description') ?? ''),
      amount: String(formData.get('amount') ?? ''),
      dataQuality: normalizeOptionalFormText(formData, 'dataQuality'),
      entryDate: normalizeOptionalFormText(formData, 'entryDate'),
      notes: normalizeOptionalFormText(formData, 'notes'),
    });
  } catch (error) {
    redirect(addSearchParams(path, { productionCostError: getProductionCostErrorCode(error) }));
  }

  revalidatePath(path);
  redirect(addSearchParams(path, { productionCostMessage: 'entrySaved' }));
}

export async function deleteProductionCostEntryAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const periodYear = String(formData.get('periodYear') ?? new Date().getFullYear());
  const path = getProductionCostsPath(locale, farmId, periodYear);

  try {
    await assertCurrentUserCanDeleteFarmData(farmId);
    await deleteProductionCostEntry(String(formData.get('entryId') ?? ''), farmId);
  } catch (error) {
    redirect(addSearchParams(path, { productionCostError: getProductionCostErrorCode(error) }));
  }

  revalidatePath(path);
  redirect(addSearchParams(path, { productionCostMessage: 'entryDeleted' }));
}

export async function generateInvoicePdfAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);
  let fileId: string;

  try {
    const result = await generateInvoicePdfForTransaction(
      farmId,
      String(formData.get('transactionId') ?? ''),
      locale,
    );
    fileId = result.fileId;
  } catch {
    redirect(addSearchParams(dashboardPath, { transactionMessage: 'invoiceGenerateError' }));
  }

  revalidatePath(dashboardPath);
  return `${localizePath(locale, `/documents/${fileId}`)}?download=1`;
}

export async function generateMonthlyReportPdfAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);
  const month = Number(formData.get('month') ?? new Date().getMonth() + 1);
  const year = Number(formData.get('year') ?? new Date().getFullYear());
  let fileId: string;

  try {
    await assertCurrentUserFeature('monthly_report');
    const result = await generateMonthlyReportPdfForFarm({
      farmId,
      month,
      year,
      locale,
    });
    fileId = result.fileId;
  } catch {
    redirect(addSearchParams(dashboardPath, { transactionMessage: 'monthlyReportGenerateError' }));
  }

  revalidatePath(dashboardPath);
  return `${localizePath(locale, `/documents/${fileId}`)}?download=1`;
}

export async function setDocumentAnimalsAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);
  const documentId = String(formData.get('documentId') ?? '');
  const detailPath = getDocumentDetailPath(locale, documentId, farmId);

  try {
    const headersList = await headers();
    await enforceRateLimit({
      action: 'document.animals',
      identifiers: [documentId, getClientIp(headersList)],
    });
    await setDocumentAnimals({
      documentId,
      animalIds: formData.getAll('animalIds').map(String),
    });
  } catch {
    redirect(addSearchParams(detailPath, { documentError: 'animalLinkError' }));
  }

  revalidatePath(dashboardPath);
  revalidatePath(detailPath);
  redirect(addSearchParams(detailPath, { documentMessage: 'animalLinkSaved' }));
}

export async function linkDocumentToAnimalAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);
  const returnPath = getAnimalDetailReturnPath(locale, farmId, formData, dashboardPath);

  try {
    await assertCurrentUserCanEditFarmData(farmId);
    const headersList = await headers();
    await enforceRateLimit({
      action: 'document.animals',
      identifiers: [farmId, getClientIp(headersList)],
    });
    await linkDocumentToAnimal({
      documentId: String(formData.get('documentId') ?? ''),
      animalId: String(formData.get('animalId') ?? formData.get('detailAnimalId') ?? ''),
    });
  } catch {
    redirect(addSearchParams(returnPath, { documentError: 'animalLinkError' }));
  }

  revalidatePath(dashboardPath);
  redirect(addSearchParams(returnPath, { documentMessage: 'animalLinkSaved' }));
}

export async function createFeedProductAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);

  try {
    await assertCurrentUserCanEditFarmData(farmId);
    const headersList = await headers();
    await enforceRateLimit({
      action: 'feed.write',
      identifiers: [farmId, getClientIp(headersList)],
    });
    await createFeedProductForFarm({
      farmId,
      name: String(formData.get('name') ?? ''),
      category: String(formData.get('category') ?? 'other'),
      supplierName: String(formData.get('supplierName') ?? ''),
      dailyConsumptionKg: String(formData.get('dailyConsumptionKg') ?? ''),
      notes: String(formData.get('notes') ?? ''),
    });
  } catch (error) {
    redirect(addSearchParams(dashboardPath, { feedError: getFeedErrorCode(error) }));
  }

  revalidatePath(dashboardPath);
  redirect(addSearchParams(dashboardPath, { feedMessage: 'productCreated' }));
}

export async function createFeedMovementAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);

  try {
    await assertCurrentUserCanEditFarmData(farmId);
    const headersList = await headers();
    await enforceRateLimit({
      action: 'feed.write',
      identifiers: [farmId, getClientIp(headersList)],
    });
    await createFeedMovementForFarm({
      farmId,
      productId: String(formData.get('productId') ?? ''),
      type: String(formData.get('type') ?? 'in'),
      quantityKg: String(formData.get('quantityKg') ?? ''),
      movementDate: String(formData.get('movementDate') ?? ''),
      notes: String(formData.get('notes') ?? ''),
      unitCostEur: String(formData.get('unitCostEur') ?? ''),
    });
  } catch (error) {
    redirect(addSearchParams(dashboardPath, { feedError: getFeedErrorCode(error) }));
  }

  revalidatePath(dashboardPath);
  redirect(addSearchParams(dashboardPath, { feedMessage: 'movementCreated' }));
}

export async function createFeedPlanAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);
  try {
    await assertCurrentUserCanEditFarmData(farmId);
    const headersList = await headers();
    await enforceRateLimit({ action: 'feed.write', identifiers: [farmId, getClientIp(headersList)] });
    await createFeedPlanForFarm({
      farmId,
      name: String(formData.get('name') ?? ''),
      stage: String(formData.get('stage') ?? 'custom') as never,
      notes: normalizeOptionalFormText(formData, 'notes'),
    });
  } catch (error) {
    redirect(addSearchParams(dashboardPath, { feedError: getFeedErrorCode(error) }));
  }
  revalidatePath(dashboardPath);
  redirect(addSearchParams(dashboardPath, { feedMessage: 'planCreated' }));
}

export async function createFeedPlanLineAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);
  try {
    await assertCurrentUserCanEditFarmData(farmId);
    const headersList = await headers();
    await enforceRateLimit({ action: 'feed.write', identifiers: [farmId, getClientIp(headersList)] });
    await createFeedPlanLineForFarm({
      farmId,
      feedPlanId: String(formData.get('feedPlanId') ?? ''),
      feedProductId: String(formData.get('feedProductId') ?? ''),
      quantityKgPerDay: normalizeOptionalFormText(formData, 'quantityKgPerDay'),
      quantityUnit: String(formData.get('quantityUnit') ?? 'kg') as never,
      frequency: String(formData.get('feedFrequency') ?? 'daily') as never,
      quantityScope: String(formData.get('feedQuantityScope') ?? 'animal') as never,
      schedule: normalizeOptionalFormText(formData, 'feedSchedule'),
      optional: formData.get('optional') === 'on',
      notes: normalizeOptionalFormText(formData, 'notes'),
    });
  } catch (error) {
    redirect(addSearchParams(dashboardPath, { feedError: getFeedErrorCode(error) }));
  }
  revalidatePath(dashboardPath);
  redirect(addSearchParams(dashboardPath, { feedMessage: 'lineCreated' }));
}

export async function assignFeedPlanAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);
  try {
    await assertCurrentUserCanEditFarmData(farmId);
    const headersList = await headers();
    await enforceRateLimit({ action: 'feed.write', identifiers: [farmId, getClientIp(headersList)] });
    if (formData.get('confirmAssignment') !== 'on') throw new Error('feed_assignment_confirmation_required');
    const assignmentInput = {
      farmId,
      feedPlanId: String(formData.get('feedPlanId') ?? ''),
      startDate: normalizeOptionalFormText(formData, 'startDate'),
      endDate: normalizeOptionalFormText(formData, 'endDate'),
    };
    if (String(formData.get('assignmentScope') ?? 'animal') === 'lot') {
      await assignFeedPlanToLotForFarm({
        ...assignmentInput,
        lotId: String(formData.get('lotId') ?? ''),
        replaceExisting: formData.get('replaceExisting') === 'on',
      });
    } else {
      await assignFeedPlanToAnimalForFarm({
        ...assignmentInput,
        animalId: String(formData.get('animalId') ?? ''),
        replaceExisting: formData.get('replaceExisting') === 'on',
      });
    }
  } catch (error) {
    redirect(addSearchParams(dashboardPath, { feedError: getFeedErrorCode(error) }));
  }
  revalidatePath(dashboardPath);
  redirect(addSearchParams(dashboardPath, { feedMessage: 'assignmentCreated' }));
}

export async function createAnimalFeedOverrideAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);
  try {
    await assertCurrentUserCanEditFarmData(farmId);
    const headersList = await headers();
    await enforceRateLimit({ action: 'feed.write', identifiers: [farmId, getClientIp(headersList)] });
    await createAnimalFeedOverrideForFarm({
      farmId,
      animalId: String(formData.get('animalId') ?? ''),
      feedProductId: String(formData.get('feedProductId') ?? ''),
      startDate: normalizeOptionalFormText(formData, 'startDate'),
      endDate: normalizeOptionalFormText(formData, 'endDate'),
      quantityKgPerDay: String(formData.get('quantityKgPerDay') ?? ''),
      reason: normalizeOptionalFormText(formData, 'reason'),
      replaceExisting: formData.get('replaceExisting') === 'on',
    });
  } catch (error) {
    redirect(addSearchParams(dashboardPath, { feedError: getFeedErrorCode(error) }));
  }
  revalidatePath(dashboardPath);
  redirect(addSearchParams(dashboardPath, { feedMessage: 'overrideCreated' }));
}

export async function createAnimalFeedRecordAction(formData: FormData) {
  const locale = getLocale(String(formData.get('locale') ?? defaultLocale));
  const farmId = String(formData.get('farmId') ?? '');
  const dashboardPath = await getDashboardPath(locale, farmId);
  const returnPath = getAnimalDetailReturnPath(locale, farmId, formData, dashboardPath);
  try {
    await assertCurrentUserCanEditFarmData(farmId);
    const headersList = await headers();
    await enforceRateLimit({ action: 'feed.write', identifiers: [farmId, getClientIp(headersList)] });
    await createAnimalFeedRecordForFarm({
      farmId,
      animalId: String(formData.get('animalId') ?? ''),
      feedProductId: normalizeOptionalFormText(formData, 'feedProductId'),
      recordDate: normalizeOptionalFormText(formData, 'recordDate'),
      quantityKg: normalizeOptionalFormText(formData, 'quantityKg'),
      optionCode: normalizeOptionalFormText(formData, 'optionCode'),
      notes: normalizeOptionalFormText(formData, 'notes'),
    });
  } catch (error) {
    redirect(addSearchParams(returnPath, { feedError: getFeedErrorCode(error) }));
  }
  revalidatePath(dashboardPath);
  redirect(addSearchParams(returnPath, { feedMessage: 'recordCreated' }));
}
