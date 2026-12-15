"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";

import {
  analyzeDocument,
  confirmExtractionDraft,
  rejectExtractionDraft,
} from "@/app/dashboard/actions";
import { ModalDialog } from "@/components/ui/ModalPortal";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { LiquidPill } from "@/components/ui/liquid";
import { TreatmentImportReview } from "@/components/dashboard/TreatmentImportReview";
import { WeightImportReview } from "@/components/dashboard/WeightImportReview";
import { validateDocumentExtractionResult } from "@/lib/ai/document-extraction.schema";
import type { Animal } from "@/lib/domain/animals/animal.types";
import type { DocumentExtraction } from "@/lib/domain/documents/document.types";
import { documentTypes } from "@/lib/domain/documents/document.types";
import type { DocumentReadResult } from "@/lib/document-reading/document-reading.types";
import type { WeightRecord } from "@/lib/domain/weight/weight.types";
import type { Locale } from "@/lib/i18n/config";
import type { Messages } from "@/lib/i18n/request";
import { useFarmAccess } from "@/components/dashboard/FarmAccessContext";

type DocumentExtractionPanelProps = {
  locale: Locale;
  documentId: string;
  farmId: string;
  extraction: DocumentExtraction | null;
  labels: Messages["dashboard"]["documentDetail"];
  documentMessages: Messages["dashboard"]["documentModule"];
  readResult: DocumentReadResult | null;
  aiMessage?: string;
  aiError?: string;
  animals: Array<Pick<Animal, "id" | "earTag" | "name">>;
  existingWeights: Array<Pick<WeightRecord, "id" | "animalId" | "weightDate" | "weightKg">>;
};

function SubmitButton({
  children,
  pendingLabel,
  variant = "primary",
}: {
  children: React.ReactNode;
  pendingLabel: string;
  variant?: "primary" | "secondary" | "danger";
}) {
  const { pending } = useFormStatus();
  const variantClassName = {
    primary:
      "bg-primary text-primary-foreground hover:opacity-90 disabled:bg-muted-foreground/35 disabled:text-card",
    secondary:
      "border border-border bg-card text-primary hover:bg-muted disabled:text-muted-foreground",
    danger:
      "border border-danger/30 bg-danger-muted text-danger hover:opacity-90 disabled:text-muted-foreground",
  }[variant];

  return (
    <button
      disabled={pending}
      aria-busy={pending}
      data-action-feedback-label={pending ? pendingLabel : undefined}
      className={`gandeo-touch-target inline-flex min-h-11 items-center justify-center rounded-full px-5 text-sm font-semibold transition-colors disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-card ${variantClassName}`}
    >
      {pending ? pendingLabel : children}
    </button>
  );
}

function getMessage(
  code: string | undefined,
  labels: Messages["dashboard"]["documentDetail"],
) {
  if (!code) {
    return null;
  }

  const messages: Record<string, string> = {
    analysisCreated: labels.analysisCreated,
    confirmed: labels.confirmed,
    rejected: labels.rejected,
    readCompleted: labels.readCompleted,
    unsupportedReadFormat: labels.unsupportedReadFormat,
    readFailed: labels.readFailed,
    unsupportedFormat: labels.unsupportedFormat,
    insufficientText: labels.insufficientText,
    analysisFailed: labels.analysisFailed,
    providerError: labels.providerError,
    modelNoResponse: labels.modelNoResponse,
    modelResponseTooLong: labels.modelResponseTooLong,
    invalidResponse: labels.invalidResponse,
    missingAiKey: labels.missingAiKey,
    missingReaderKey: labels.missingReaderKey,
    pendingDraft: labels.pendingDraft,
    insufficientInformation: labels.insufficientInformation,
    rateLimited: labels.rateLimited,
    documentAnalysisQuotaReached: labels.documentAnalysisQuotaReached,
    confirmError: labels.confirmError,
    rejectError: labels.rejectError,
    partialImport: labels.partialImport,
  };

  return messages[code] ?? labels.analysisFailed;
}

function getSafeExtractionData(extraction: DocumentExtraction | null) {
  if (!extraction) {
    return null;
  }

  try {
    return validateDocumentExtractionResult(extraction.extractedData);
  } catch {
    return null;
  }
}

export function DocumentExtractionPanel({
  locale,
  documentId,
  farmId,
  extraction,
  labels,
  documentMessages,
  readResult,
  aiMessage,
  aiError,
  animals,
  existingWeights,
}: DocumentExtractionPanelProps) {
  const { canEditFarmData } = useFarmAccess();
  const message = getMessage(aiMessage, labels);
  const error = getMessage(aiError, labels);
  const data = getSafeExtractionData(extraction);
  const hasInvalidStoredDraft = Boolean(extraction && !data);
  const warnings = [
    ...(extraction?.warnings ?? [])
      .map((warning) => String(warning || "").trim())
      .filter(Boolean),
    ...(data?.warnings ?? []),
  ];
  const isPendingReview = extraction?.status === "needs_review";
  const isConfirmed = extraction?.status === "confirmed";
  const [closedExtractionId, setClosedExtractionId] = useState<string | null>(
    null,
  );
  const isReviewOpen = isPendingReview && closedExtractionId !== extraction?.id;
  const reviewTitleId = `document-extraction-review-title-${extraction?.id ?? documentId}`;

  const panel = (
    <section
      className={`gandeo-surface gandeo-copy-safe rounded-[1.25rem] border p-5 shadow-sm dark:shadow-none md:p-6 ${
        isPendingReview
          ? "border-primary/25 bg-card ring-4 ring-primary/8"
          : "border-border bg-card"
      }`}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <LiquidPill tone={isConfirmed ? 'success' : isPendingReview ? 'primary' : 'muted'} className="w-fit px-3 py-1 text-sm font-semibold">
            {labels.wizard.stepDocument}
          </LiquidPill>
          <h2 id={reviewTitleId} className="mt-1 text-2xl font-bold tracking-tight text-foreground">
            {isConfirmed
              ? labels.confirmed
              : data
                ? labels.proposedDraft
                : labels.wizard.waitingTitle}
          </h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {isConfirmed
              ? labels.wizard.confirmedText
              : data
                ? labels.wizard.reviewText
                : labels.wizard.waitingText}
          </p>
        </div>
        {!isConfirmed && canEditFarmData && extraction?.status !== "needs_review" ? (
          <form action={analyzeDocument}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="documentId" value={documentId} />
            <input type="hidden" name="farmId" value={farmId} />
            <SubmitButton pendingLabel={labels.analyzing}>
              {aiError && readResult?.status === "completed"
                ? labels.retryAnalysis
                : labels.analyze}
            </SubmitButton>
          </form>
        ) : null}
      </div>

      {message ? (
        <p className="mt-5 rounded-md border border-accent/30 bg-success-muted px-3 py-2 text-sm text-primary">
          {message}
        </p>
      ) : null}

      {error ? (
        <div className="mt-5 rounded-md border border-danger/30 bg-danger-muted px-3 py-2 text-sm text-danger">
          <p>
            {readResult?.status === "completed"
              ? labels.readButNoDraft
              : error}
          </p>
          {readResult?.status === "completed" ? (
            <p className="mt-1">{error}</p>
          ) : null}
          <p className="mt-1">{labels.manualComplete}</p>
        </div>
      ) : null}

      {hasInvalidStoredDraft ? (
        <div className="mt-5 rounded-2xl border border-danger/30 bg-danger-muted p-4">
          <p className="text-sm text-danger">{labels.invalidResponse}</p>
          {canEditFarmData && extraction?.status === "needs_review" ? (
            <form action={rejectExtractionDraft} className="mt-3">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="documentId" value={documentId} />
              <input type="hidden" name="farmId" value={farmId} />
              <input type="hidden" name="extractionId" value={extraction.id} />
              <SubmitButton pendingLabel={labels.rejecting} variant="danger">
                {labels.rejectDraft}
              </SubmitButton>
            </form>
          ) : null}
        </div>
      ) : null}

      {data ? (
        <div className="mt-6 space-y-5">
          {extraction?.status === "needs_review" ? (
            <form
              action={confirmExtractionDraft}
              onSubmit={canEditFarmData ? undefined : (event) => event.preventDefault()}
              className="gandeo-control-surface rounded-[1.25rem] border border-primary/20 bg-accent/10 p-4"
            >
              <fieldset disabled={!canEditFarmData} className="contents">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="documentId" value={documentId} />
              <input type="hidden" name="farmId" value={farmId} />
              <input type="hidden" name="extractionId" value={extraction.id} />
              {data.confidence != null && <input type="hidden" name="confidence" value={String(data.confidence)} />}

              <div className="grid gap-4 sm:grid-cols-2">
                <ReviewSelect
                  label={labels.documentType}
                  name="documentType"
                  defaultValue={data.document_type}
                >
                  {documentTypes.map((documentType) => (
                    <option key={documentType} value={documentType}>
                      {documentMessages.typeLabels[documentType]}
                    </option>
                  ))}
                </ReviewSelect>
                <ReviewInput
                  label={labels.documentDate}
                  name="documentDate"
                  type="date"
                  defaultValue={data.document_date ?? ""}
                />
                <ReviewInput
                  label={labels.supplier}
                  name="supplierName"
                  defaultValue={data.supplier_name ?? ""}
                  placeholder={labels.noSupplier}
                />
                <ReviewInput
                  label={labels.customer}
                  name="customerName"
                  defaultValue={data.customer_name ?? ""}
                  placeholder={labels.noCustomer}
                />
                <ReviewInput
                  label={labels.invoiceNumber}
                  name="invoiceNumber"
                  defaultValue={data.invoice_number ?? ""}
                />
                <div className="mb-4 grid gap-4">
                  <ReviewInput
                    label={labels.baseAmount}
                    name="baseAmount"
                    inputMode="decimal"
                    defaultValue={
                      data.base_amount == null ? "" : data.base_amount.toFixed(2)
                    }
                  />
                  <div className="grid grid-cols-2 gap-4">
                    <ReviewInput
                      label={labels.taxPercentage}
                      name="taxPercentage"
                      inputMode="decimal"
                      defaultValue={
                        data.tax_percentage == null ? "" : data.tax_percentage.toFixed(2)
                      }
                    />
                    <ReviewInput
                      label={labels.taxAmount}
                      name="taxAmount"
                      inputMode="decimal"
                      defaultValue={
                        data.tax_amount == null ? "" : data.tax_amount.toFixed(2)
                      }
                    />
                  </div>
                </div>
                <ReviewInput
                  label={labels.totalAmount}
                  name="totalAmount"
                  inputMode="decimal"
                  defaultValue={
                    data.total_amount == null ? "" : data.total_amount.toFixed(2)
                  }
                />
                <ReviewInput
                  label={labels.currency}
                  name="currency"
                  defaultValue={data.currency}
                  maxLength={3}
                  className="uppercase"
                />
                <ReviewInput
                  label={labels.suggestedTitle}
                  name="titleSuggestion"
                  defaultValue={data.title_suggestion ?? ""}
                />
                <ReviewTextarea
                  label={labels.suggestedNotes}
                  name="notesSuggestion"
                  defaultValue={data.notes_suggestion ?? ""}
                />
                {data.confidence != null ? (
                  <div className="flex flex-col">
                    <span className="mb-2 block text-xs font-semibold uppercase text-muted-foreground">
                      {labels.confidence}
                    </span>
                    <div className="flex h-11 w-full items-center rounded-xl border border-border bg-muted/50 px-3 text-sm text-muted-foreground">
                      {Math.round(data.confidence * 100)}%
                    </div>
                  </div>
                ) : null}
              </div>

              {(data.animals && data.animals.length > 0) || (data.medications && data.medications.length > 0) || (data.treatments && data.treatments.length > 0) || (data.weights && data.weights.length > 0) || (data.lots && data.lots.length > 0) || (data.lotAssignments && data.lotAssignments.length > 0) ? (
                <div className="mt-6 border-t border-border pt-6">
                  <h3 className="mb-4 text-lg font-bold text-foreground">
                    {labels.detectedEntities}
                  </h3>
                  <div className="space-y-4">
                    {data.animals?.map((animal, i) => (
                      <label key={`animal-${i}`} className="flex items-start gap-3 rounded-xl border border-primary/20 bg-card p-3 transition hover:bg-muted/50 cursor-pointer">
                        <input type="checkbox" name="import_animals" value={JSON.stringify(animal)} defaultChecked className="h-5 w-5 rounded border-border text-primary focus:ring-primary" />
                        <div>
                          <p className="text-sm font-semibold text-foreground">{labels.detectedAnimal}: {animal.earTag}</p>
                          <p className="text-xs text-muted-foreground">
                            {animal.sex === 'female' ? labels.animalSexFemale : animal.sex === 'male' ? labels.animalSexMale : labels.animalSexUnknown}
                            {animal.birthDate ? ` • ${labels.animalBirth}: ${animal.birthDate}` : ''}
                            {animal.breed ? ` • ${labels.animalBreed}: ${animal.breed}` : ''}
                            {animal.origin ? ` • ${labels.animalOrigin}: ${animal.origin}` : ''}
                          </p>
                        </div>
                      </label>
                    ))}

                    {data.medications?.map((med, i) => (
                      <label key={`med-${i}`} className="flex items-start gap-3 rounded-xl border border-primary/20 bg-card p-3 transition hover:bg-muted/50 cursor-pointer">
                        <input type="checkbox" name="import_medications" value={JSON.stringify(med)} defaultChecked className="h-5 w-5 rounded border-border text-primary focus:ring-primary" />
                        <div>
                          <p className="text-sm font-semibold text-foreground">{labels.detectedMedication}: {med.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {med.activeIngredient ? `${labels.medicationActiveIngredient}: ${med.activeIngredient}` : labels.medicationNoActiveIngredient}
                            {med.withdrawalDaysMeat != null ? ` • ${labels.medicationWithdrawalMeat}: ${med.withdrawalDaysMeat}d` : ''}
                            {med.withdrawalDaysMilk != null ? ` • ${labels.medicationWithdrawalMilk}: ${med.withdrawalDaysMilk}d` : ''}
                          </p>
                        </div>
                      </label>
                    ))}

                    {data.treatments?.some((treatment) => treatment.actionId) ? (
                      <TreatmentImportReview
                        treatments={data.treatments.filter((treatment) => treatment.actionId)}
                        animals={animals}
                        labels={labels.treatmentImport}
                        canEdit={canEditFarmData}
                      />
                    ) : null}

                    {data.weights?.length ? (
                      <WeightImportReview
                        weights={data.weights}
                        animals={animals}
                        existingWeights={existingWeights}
                        labels={labels.weightImport}
                        locale={locale}
                        canEdit={canEditFarmData}
                      />
                    ) : null}

                    {data.treatments?.filter((treatment) => !treatment.actionId).map((treatment, i) => (
                      <label key={`treatment-${i}`} className="flex items-start gap-3 rounded-xl border border-primary/20 bg-card p-3 transition hover:bg-muted/50 cursor-pointer">
                        <div>
                          <p className="text-sm font-semibold text-foreground">{labels.detectedTreatment}: {treatment.type} {treatment.treatmentDate ? `(${treatment.treatmentDate})` : ''}</p>
                          <p className="text-xs text-muted-foreground">
                            {treatment.animalEarTag ? `${labels.treatmentAnimal}: ${treatment.animalEarTag}` : ''}
                            {treatment.medicationName ? ` • ${labels.treatmentMedication}: ${treatment.medicationName}` : ''}
                            {treatment.dosage ? ` • ${labels.treatmentDosage}: ${treatment.dosage}` : ''}
                          </p>
                        </div>
                      </label>
                    ))}

                    {data.lots?.map((lot, i) => (
                      <label key={`lot-${i}`} className="flex cursor-pointer items-start gap-3 rounded-xl border border-primary/20 bg-card p-3 transition hover:bg-muted/50">
                        <input type="checkbox" name="import_lots" value={JSON.stringify(lot)} defaultChecked className="h-5 w-5 rounded border-border text-primary focus:ring-primary" />
                        <div>
                          <p className="text-sm font-semibold text-foreground">{labels.detectedLot}: {lot.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {lot.description || labels.noDescription}
                            {lot.createdDate ? ` • ${labels.createdOn}: ${lot.createdDate}` : ''}
                          </p>
                        </div>
                      </label>
                    ))}

                    {data.lotAssignments?.map((assignment, i) => (
                      <label key={`lot-assignment-${i}`} className="flex cursor-pointer items-start gap-3 rounded-xl border border-primary/20 bg-card p-3 transition hover:bg-muted/50">
                        <input type="checkbox" name="import_lot_assignments" value={JSON.stringify(assignment)} defaultChecked className="h-5 w-5 rounded border-border text-primary focus:ring-primary" />
                        <div>
                          <p className="text-sm font-semibold text-foreground">{assignment.earTag} → {assignment.lotName}</p>
                          {assignment.assignedDate ? (
                            <p className="text-xs text-muted-foreground">{labels.assignedOn}: {assignment.assignedDate}</p>
                          ) : null}
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
              ) : null}

              <ReviewTextarea
                label={labels.warnings}
                name="warnings"
                defaultValue={[...new Set(warnings)].join("\n")}
                className="mt-4"
              />

              <p className="mt-4 text-sm font-medium text-muted-foreground">
                {labels.wizard.confirmHelp}
              </p>
              <div className="mt-4">
                <SubmitButton pendingLabel={labels.confirming}>
                  <span
                    data-analytics-event="document_draft_confirm_click"
                    data-analytics-label="document_review"
                  >
                    {labels.confirmDraft}
                  </span>
                </SubmitButton>
              </div>
              </fieldset>
            </form>
          ) : (
            <p className="rounded-2xl border border-border bg-muted px-4 py-3 text-sm text-muted-foreground">
              {extraction?.status === "confirmed"
                ? labels.confirmed
                : labels.rejected}
            </p>
          )}
        </div>
      ) : null}

    </section>
  );

  if (isPendingReview && isReviewOpen) {
    return (
      <ModalDialog
        labelledBy={reviewTitleId}
        onClose={() => setClosedExtractionId(extraction?.id ?? null)}
        panelClassName="max-w-5xl border-0 bg-transparent shadow-none"
      >
        <div className="mb-3 flex justify-end">
          <button
            type="button"
            onClick={() => setClosedExtractionId(extraction?.id ?? null)}
            className="inline-flex h-11 items-center gap-2 rounded-full border border-border bg-card px-4 text-sm font-semibold text-foreground shadow-sm transition-colors hover:bg-muted"
            aria-label={labels.closePreview}
          >
            <CloseIcon />
            {labels.closePreview}
          </button>
        </div>
        {panel}
      </ModalDialog>
    );
  }

  return panel;
}

function ReviewInput({
  label,
  className = "",
  ...props
}: {
  label: string;
} & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="mb-2 block text-xs font-semibold uppercase text-muted-foreground">
        {label}
      </span>
      <input
        {...props}
        className={`h-11 w-full rounded-xl border border-border bg-card px-3 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-ring/25 ${className}`}
      />
    </label>
  );
}

function ReviewSelect({
  label,
  children,
  ...props
}: {
  label: string;
  children: React.ReactNode;
} & Omit<React.ComponentProps<typeof SearchableSelect>, 'children'>) {
  return (
    <label className="block">
      <span className="mb-2 block text-xs font-semibold uppercase text-muted-foreground">
        {label}
      </span>
      <SearchableSelect
        {...props}
        className="h-11 w-full rounded-xl border border-border bg-card px-3 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-ring/25"
      >
        {children}
      </SearchableSelect>
    </label>
  );
}

function ReviewTextarea({
  label,
  className = "",
  ...props
}: {
  label: string;
} & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-2 block text-xs font-semibold uppercase text-muted-foreground">
        {label}
      </span>
      <textarea
        {...props}
        rows={props.rows ?? 3}
        className="w-full rounded-xl border border-border bg-card px-3 py-2 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-ring/25"
      />
    </label>
  );
}

function CloseIcon() {
  return (
    <svg
      aria-hidden="true"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 24 24"
    >
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  );
}
