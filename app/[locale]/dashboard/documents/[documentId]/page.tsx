import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';

import { setDocumentAnimalsAction } from '@/app/dashboard/actions';
import { DocumentAutoAnalyzer } from '@/components/dashboard/DocumentAutoAnalyzer';
import { DocumentFileViewer } from '@/components/dashboard/DocumentFileViewer';
import { DocumentExtractionPanel } from '@/components/dashboard/DocumentExtractionPanel';
import { DocumentPreview } from '@/components/dashboard/DocumentPreview';
import { DocumentTransactionPanel } from '@/components/dashboard/DocumentTransactionPanel';
import { DeleteDocumentForm } from '@/components/dashboard/DeleteDocumentForm';
import { AnimalAssignmentPicker } from '@/components/dashboard/AnimalAssignmentPicker';
import { resolveCurrentUserCommercialAccess } from '@/lib/billing/commercial-access';
import {
  type DocumentStatus,
  type DocumentType,
} from '@/lib/domain/documents/document.types';
import {
  getDocumentAnimalLinksForFarm,
  getDocumentDetail,
  getDocumentFileSignedUrl,
  getLatestDocumentReadResult,
  getLatestDocumentExtraction,
} from '@/lib/domain/documents/document.service';
import { getDocumentToolsPath } from '@/lib/domain/documents/document-navigation';
import { getAnimalsForFarm } from '@/lib/domain/animals/animal.service';
import { getCurrentUserFarms } from '@/lib/domain/farms/farm.service';
import {
  getDocumentTransactionDefaults,
  getTransactionForDocument,
} from '@/lib/domain/transactions/transaction.service';
import { isLocale, type Locale } from '@/lib/i18n/config';
import { localizePath } from '@/lib/i18n/navigation';
import { getIntlLocale } from '@/lib/i18n/intl';
import { getMessages } from '@/lib/i18n/request';
import { resolveDashboardReturnHref } from '@/lib/navigation/dashboard-return';
import { createClient } from '@/lib/supabase/server';
import { DashboardShell } from '@/components/navigation/DashboardShell';
import { DashboardPageContainer } from '@/components/navigation/DashboardPageContainer';
import { getFarmCapabilities } from '@/lib/domain/farms/farm-permissions';
import { getWeightRecordsForFarm } from '@/lib/domain/weight/weight.service';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

type DocumentDetailPageProps = {
  params: Promise<{
    locale: string;
    documentId: string;
  }>;
  searchParams: Promise<{
    aiError?: string;
    aiMessage?: string;
    documentError?: string;
    documentMessage?: string;
    transactionError?: string;
    transactionMessage?: string;
    autoAnalyze?: string;
    returnTo?: string;
  }>;
};

function formatDisplayDate(value: string | null, locale: Locale, fallback: string) {
  if (!value) {
    return fallback;
  }

  return new Intl.DateTimeFormat(locale === 'gl' ? 'gl-ES' : 'es-ES', {
    dateStyle: 'medium',
  }).format(new Date(`${value}T00:00:00`));
}

function formatAmount(value: string | null, currency: string, locale: Locale) {
  if (!value) {
    return '-';
  }

  return new Intl.NumberFormat(locale === 'gl' ? 'gl-ES' : 'es-ES', {
    style: 'currency',
    currency,
  }).format(Number(value));
}

function formatFileSize(sizeBytes: number | null, locale: Locale) {
  if (!sizeBytes) {
    return '-';
  }

  if (sizeBytes < 1024 * 1024) {
    return `${new Intl.NumberFormat(getIntlLocale(locale), {
      maximumFractionDigits: 0,
    }).format(Math.round(sizeBytes / 1024))} KB`;
  }

  return `${new Intl.NumberFormat(getIntlLocale(locale), {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(sizeBytes / 1024 / 1024)} MB`;
}

function getPreviewType(mimeType: string | null) {
  if (mimeType === 'application/pdf') {
    return 'pdf';
  }

  if (mimeType?.startsWith('image/')) {
    return 'image';
  }

  return 'unsupported';
}

function FlowStep({
  label,
  state,
}: {
  label: string;
  state: 'done' | 'current' | 'pending';
}) {
  const className = {
    done: 'border-primary bg-primary text-primary-foreground',
    current: 'border-primary bg-accent/15 text-primary',
    pending: 'border-border bg-muted text-muted-foreground',
  }[state];

  return (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <span
        className={`h-3 w-3 shrink-0 rounded-full border ${className}`}
      />
      <span className="min-w-0 text-sm font-semibold text-foreground">
        {label}
      </span>
    </div>
  );
}

export default async function DocumentDetailPage({
  params,
  searchParams,
}: DocumentDetailPageProps) {
  const { locale: localeParam, documentId } = await params;

  if (!isLocale(localeParam)) {
    notFound();
  }

  const locale: Locale = localeParam;
  const messages = getMessages(locale);
  const detail = messages.dashboard.documentDetail;
  const documentFlow = messages.documentFlow;
  const documentMessages = messages.dashboard.documentModule;
  const dashboardBasePath = localizePath(locale, '/dashboard');
  const query = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();

  if (!data?.claims) {
    redirect(
      `${localizePath(locale, '/login')}?next=${encodeURIComponent(`${dashboardBasePath}/documents/${documentId}`)}`,
    );
  }

  if (!(await resolveCurrentUserCommercialAccess()).allowed) {
    await supabase.auth.signOut();
    redirect(
      `${localizePath(locale, '/login')}?next=${encodeURIComponent(`${dashboardBasePath}/documents/${documentId}`)}&error=subscriptionRequired`,
    );
  }
  const userEmail = data.claims.email ?? 'gandeo';

  const document = await getDocumentDetail(documentId);
  const fallbackReturnPath = document
    ? getDocumentToolsPath(locale, document.farmId)
    : dashboardBasePath;
  const returnPath = resolveDashboardReturnHref(
    query.returnTo,
    locale,
    fallbackReturnPath,
  );
  const firstFile = document?.files[0] ?? null;
  const [
    latestExtraction,
    latestReadResult,
    linkedTransaction,
    transactionDefaults,
    animals,
    weightRecords,
    allDocumentAnimalLinks,
    farms,
    previewUrl,
  ] = await Promise.all([
    document ? getLatestDocumentExtraction(document.id) : Promise.resolve(null),
    document ? getLatestDocumentReadResult(document.id) : Promise.resolve(null),
    document ? getTransactionForDocument(document.id) : Promise.resolve(null),
    document ? getDocumentTransactionDefaults(document.id) : Promise.resolve(null),
    document ? getAnimalsForFarm(document.farmId) : Promise.resolve([]),
    document ? getWeightRecordsForFarm(document.farmId) : Promise.resolve([]),
    document ? getDocumentAnimalLinksForFarm(document.farmId) : Promise.resolve([]),
    getCurrentUserFarms(),
    firstFile ? getDocumentFileSignedUrl(firstFile.id) : Promise.resolve(null),
  ]);
  const documentAnimalLinks = document
    ? allDocumentAnimalLinks.filter((link) => link.documentId === document.id)
    : [];
  const selectedAnimalIds = new Set(
    documentAnimalLinks.map((link) => link.animalId),
  );
  const previewType = firstFile ? getPreviewType(firstFile.mimeType) : null;
  const farmRole = farms.find((farm) => farm.id === document?.farmId)?.role ?? 'viewer';
  const { canEditFarmData, canDeleteFarmData } = getFarmCapabilities(farmRole);
  const hasPendingDraft = latestExtraction?.status === 'needs_review';
  const hasConfirmedDocument = document?.status === 'confirmed';
  const hasLinkedTransaction = Boolean(linkedTransaction);
  const canCreateTransaction = Boolean(
    hasConfirmedDocument &&
      !hasLinkedTransaction &&
      transactionDefaults?.totalAmount &&
      Number(transactionDefaults.totalAmount) > 0 &&
      ['invoice_purchase', 'invoice_sale'].includes(
        transactionDefaults.documentType,
      ),
  );
  const isDone = hasConfirmedDocument && (!canCreateTransaction || hasLinkedTransaction);

  return (
    <DashboardShell
      locale={locale}
      farmId={document?.farmId}
      userEmail={userEmail}
      farms={farms}
      backHref={returnPath}
      backLabel={detail.back}
    >
      <div className="min-h-screen bg-background text-foreground">
      <DashboardPageContainer className="py-8 md:py-10">
        {!document ? (
          <section className="rounded-[1.75rem] border border-border bg-card p-8 shadow-sm dark:shadow-none">
            <p className="text-sm font-semibold text-primary">
              {detail.notFound}
            </p>
            <h1 className="mt-3 text-3xl font-bold tracking-tight">
              {detail.noAccess}
            </h1>
          </section>
        ) : (
          <>
            <div
              data-document-detail-header
              className="mb-6 rounded-[1.75rem] border border-border bg-card/95 p-5 shadow-sm backdrop-blur dark:shadow-none md:p-6 lg:sticky lg:top-[5.5rem] lg:z-30"
            >
              <div className="flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
                    {detail.title}
                  </p>
                  <h1 className="mt-2 break-words text-3xl font-bold tracking-tight md:text-4xl">
                    {document.title}
                  </h1>
                  <div className="mt-4 flex flex-wrap gap-2 text-sm">
                    <span className="rounded-full bg-accent/15 px-3 py-1 font-semibold text-primary">
                      {
                        documentMessages.statusLabels[
                          document.status as DocumentStatus
                        ]
                      }
                    </span>
                    <span className="rounded-full bg-muted px-3 py-1 text-muted-foreground">
                      {
                        documentMessages.typeLabels[
                          document.documentType as DocumentType
                        ]
                      }
                    </span>
                    <span className="rounded-full bg-muted px-3 py-1 text-muted-foreground">
                      {formatDisplayDate(
                        document.documentDate,
                        locale,
                        detail.noDate,
                      )}
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2 xl:max-w-[34rem] xl:justify-end">
                  {firstFile ? (
                    <>
                      {previewUrl && previewType ? (
                        <DocumentFileViewer
                          filename={firstFile.originalFilename}
                          previewType={previewType}
                          previewUrl={previewUrl}
                          openLabel={detail.viewFile}
                          closeLabel={detail.closePreview}
                          previewUnavailable={detail.previewUnavailable}
                        />
                      ) : (
                        <Link
                          href={`/${locale}/documents/${firstFile.id}`}
                          className="gandeo-touch-target inline-flex items-center rounded-full border border-border bg-card px-4 py-2 text-sm font-semibold text-primary transition-colors hover:bg-muted focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-card"
                        >
                          {detail.viewFile}
                        </Link>
                      )}
                      <Link
                        href={`/${locale}/documents/${firstFile.id}?download=1`}
                        className="gandeo-touch-target inline-flex items-center rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-card"
                      >
                        {detail.downloadFile}
                      </Link>
                    </>
                  ) : null}
                  {canDeleteFarmData ? (
                    <DeleteDocumentForm
                      locale={locale}
                      documentId={document.id}
                      farmId={document.farmId}
                      label={detail.deleteDocument}
                      cancelLabel={detail.cancel}
                      confirmText={detail.deleteConfirm}
                    />
                  ) : null}
                </div>
              </div>
            </div>

            <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(19rem,26rem)]">
            <section className="min-w-0 rounded-[1.75rem] border border-border bg-card p-6 shadow-sm dark:shadow-none md:p-8">
              <div className="mb-6 rounded-[1.5rem] border border-border bg-muted p-4">
                <p className="text-sm font-semibold text-primary">
                  {detail.wizard.eyebrow}
                </p>
                <h2 className="mt-1 text-2xl font-bold tracking-tight text-foreground">
                  {isDone
                    ? detail.wizard.doneTitle
                    : hasPendingDraft
                      ? detail.wizard.reviewTitle
                      : canCreateTransaction
                        ? detail.wizard.movementTitle
                        : detail.wizard.waitingTitle}
                </h2>
                <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
                  {isDone
                    ? detail.wizard.confirmedText
                    : hasPendingDraft
                      ? detail.wizard.reviewText
                      : canCreateTransaction
                        ? detail.wizard.movementText
                        : detail.wizard.waitingText}
                </p>
                <div className="mt-5 grid gap-3 md:grid-cols-4">
                  {documentFlow.steps.map((step, index) => (
                    <div key={step} className="flex items-center gap-3">
                      <FlowStep
                        label={step}
                        state={
                          index === 0
                            ? hasPendingDraft || hasConfirmedDocument
                              ? 'done'
                              : 'current'
                            : index === 1
                              ? hasConfirmedDocument
                                ? 'done'
                                : hasPendingDraft
                                  ? 'current'
                                  : 'pending'
                              : index === 2
                                ? hasLinkedTransaction
                                  ? 'done'
                                  : canCreateTransaction
                                    ? 'current'
                                    : 'pending'
                                : hasLinkedTransaction
                                  ? 'done'
                                  : 'pending'
                        }
                      />
                      {index < documentFlow.steps.length - 1 ? (
                        <span className="hidden h-px flex-1 bg-border md:block" />
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>

              {query.documentMessage === 'saved' ? (
                <p className="mb-5 rounded-md border border-accent/30 bg-success-muted px-3 py-2 text-sm text-primary">
                  {detail.saved}
                </p>
              ) : null}

              {query.documentMessage === 'analysisDeferred' ? (
                <p className="mb-5 rounded-md border border-accent/30 bg-success-muted px-3 py-2 text-sm text-primary">
                  {detail.analysisDeferred}
                </p>
              ) : null}

              {query.documentMessage === 'animalLinkSaved' ? (
                <p className="mb-5 rounded-md border border-accent/30 bg-success-muted px-3 py-2 text-sm text-primary">
                  {detail.associatedAnimalsSaved}
                </p>
              ) : null}

              {query.documentError ? (
                <p className="mb-5 rounded-md border border-danger/30 bg-danger-muted px-3 py-2 text-sm text-danger">
                  {detail.saveError}
                </p>
              ) : null}

              {canEditFarmData ? <DocumentAutoAnalyzer
                documentId={document.id}
                shouldAutoAnalyze={query.autoAnalyze === '1'}
                hasFinishedExtraction={
                  latestExtraction?.status === 'needs_review' ||
                  latestExtraction?.status === 'confirmed'
                }
                labels={detail}
              /> : null}

              <div className="space-y-6">
                <DocumentExtractionPanel
                  locale={locale}
                  documentId={document.id}
                  farmId={document.farmId}
                  extraction={latestExtraction}
                  labels={detail}
                  documentMessages={documentMessages}
                  readResult={latestReadResult}
                  aiMessage={query.aiMessage}
                  aiError={query.aiError}
                  animals={animals}
                  existingWeights={weightRecords}
                />

                {canCreateTransaction || hasLinkedTransaction ? (
                  <DocumentTransactionPanel
                    locale={locale}
                    documentId={document.id}
                    farmId={document.farmId}
                    labels={messages.dashboard.economy}
                    flowLabels={documentFlow}
                    defaults={transactionDefaults}
                    transaction={linkedTransaction}
                    transactionMessage={query.transactionMessage}
                    transactionError={query.transactionError}
                  />
                ) : null}
              </div>
            </section>

            <aside className="min-w-0 self-start space-y-5 lg:sticky lg:top-[6.5rem]">
              <section className="rounded-[1.75rem] border border-border bg-card p-6 shadow-sm dark:shadow-none">
                <h2 className="text-lg font-semibold text-primary">
                  {detail.file}
                </h2>
                {firstFile ? (
                  <div className="mt-5 rounded-2xl border border-border bg-muted p-4">
                    <p className="break-all font-semibold text-foreground">
                      {firstFile.originalFilename}
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {firstFile.mimeType ?? '-'} ·{' '}
                      {formatFileSize(firstFile.sizeBytes, locale)}
                    </p>
                  </div>
                ) : (
                  <p className="mt-4 text-sm text-muted-foreground">-</p>
                )}
              </section>

              {firstFile && previewUrl && previewType ? (
                <DocumentPreview
                  filename={firstFile.originalFilename}
                  previewType={previewType}
                  previewUrl={previewUrl}
                  labels={detail}
                />
              ) : null}

              <section className="rounded-[1.75rem] border border-border bg-card p-6 shadow-sm dark:shadow-none">
                <h2 className="text-lg font-semibold text-primary">
                  {detail.metadata}
                </h2>
                <dl className="mt-5 space-y-4 text-sm">
                  <div>
                    <dt className="text-muted-foreground">{detail.supplier}</dt>
                    <dd className="mt-1 font-medium">
                      {document.supplierName || detail.noSupplier}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">{detail.customer}</dt>
                    <dd className="mt-1 font-medium">
                      {document.customerName || detail.noCustomer}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">
                      {detail.totalAmount}
                    </dt>
                    <dd className="mt-1 font-medium">
                      {formatAmount(
                        document.totalAmount,
                        document.currency,
                        locale,
                      )}
                    </dd>
                  </div>
                </dl>
              </section>

              <section className="rounded-[1.75rem] border border-border bg-card p-6 shadow-sm dark:shadow-none">
                <h2 className="text-lg font-semibold text-primary">
                  {detail.associatedAnimals}
                </h2>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  {detail.associatedAnimalsText}
                </p>
                {animals.length === 0 ? (
                  <p className="mt-4 rounded-2xl border border-dashed border-border bg-muted p-4 text-sm text-muted-foreground">
                    {detail.noAnimals}
                  </p>
                ) : (
                  <form action={setDocumentAnimalsAction} className="mt-4 grid gap-3">
                    <fieldset disabled={!canEditFarmData} className="contents">
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="documentId" value={document.id} />
                    <input type="hidden" name="farmId" value={document.farmId} />
                    <AnimalAssignmentPicker
                      animals={animals}
                      selectedAnimalIds={Array.from(selectedAnimalIds)}
                      searchPlaceholder={messages.dashboard.economy.searchAnimals}
                      noMatchesLabel={messages.dashboard.economy.noAnimalMatches}
                      noNameLabel={messages.dashboard.economy.noName}
                    />
                    <button className="gandeo-touch-target h-11 w-fit rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground">
                      {detail.saveAssociatedAnimals}
                    </button>
                    </fieldset>
                  </form>
                )}
              </section>

            </aside>
            </div>
          </>
        )}
      </DashboardPageContainer>
    </div>
    </DashboardShell>
  );
}
