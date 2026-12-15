"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";

import { DashboardPagination } from "@/components/dashboard/DashboardPagination";
import { DashboardContextLink, rememberDashboardReturnContext } from "@/components/navigation/DashboardContextLink";
import { ModalPortal } from "@/components/ui/ModalPortal";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import {
  type DocumentStatus,
  type DocumentType,
  type DocumentWithFiles,
  type SourceChannel,
} from "@/lib/domain/documents/document.types";
import { getDocumentDetailPath } from "@/lib/domain/documents/document-navigation";
import type { Locale } from "@/lib/i18n/config";
import { formatRegionalDateTime } from "@/lib/i18n/date";
import type { Messages } from "@/lib/i18n/request";

type DocumentsTableProps = {
  locale: Locale;
  documents: DocumentWithFiles[];
  messages: Messages["dashboard"]["documentModule"];
  previewMode?: boolean;
};

type SortKey =
  | "title"
  | "documentType"
  | "status"
  | "supplier"
  | "uploadedAt"
  | "channel";

type SortDirection = "asc" | "desc";

type PreviewFile = {
  id: string;
  filename: string;
  mimeType: string | null;
} | null;

function formatDate(value: string, locale: Locale) {
  return formatRegionalDateTime(value, locale, {
    dateStyle: "short",
    timeStyle: "short",
  });
}

function getPreviewType(mimeType: string | null) {
  if (mimeType === "application/pdf") {
    return "pdf";
  }

  if (mimeType?.startsWith("image/")) {
    return "image";
  }

  return "unsupported";
}

function getStatusClass(status: DocumentStatus) {
  const styles: Record<DocumentStatus, string> = {
    confirmed:
      "border-accent/25 bg-success-muted text-primary",
    received:
      "border-warning/25 bg-warning-muted text-warning",
    pending_review:
      "border-info/25 bg-info/10 text-info",
    rejected:
      "border-border bg-muted text-muted-foreground",
    error:
      "border-danger/25 bg-danger-muted text-danger",
  };

  return styles[status];
}

function compareValues(a: string | number, b: string | number) {
  if (typeof a === "number" && typeof b === "number") {
    return a - b;
  }

  return String(a).localeCompare(String(b), "es", {
    numeric: true,
    sensitivity: "base",
  });
}

function getSortValue(document: DocumentWithFiles, key: SortKey) {
  const values: Record<SortKey, string | number> = {
    title: document.title,
    documentType: document.documentType,
    status: document.status,
    supplier: document.supplierName || "",
    uploadedAt: new Date(document.createdAt).getTime(),
    channel: document.sourceChannel,
  };

  return values[key];
}

function SortButton({
  label,
  column,
  sortKey,
  sortDirection,
  onSort,
}: {
  label: string;
  column: SortKey;
  sortKey: SortKey;
  sortDirection: SortDirection;
  onSort: (column: SortKey) => void;
}) {
  const active = sortKey === column;

  return (
    <button
      type="button"
      onClick={() => onSort(column)}
      className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-left text-xs font-semibold uppercase text-muted-foreground transition-colors hover:bg-card hover:text-foreground"
    >
      {label}
      <span className={`text-[10px] ${active ? "opacity-100" : "opacity-35"}`}>
        {active && sortDirection === "asc" ? "↑" : "↓"}
      </span>
    </button>
  );
}

export function DocumentsTable({
  locale,
  documents,
  messages,
  previewMode = false,
}: DocumentsTableProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [sortKey, setSortKey] = useState<SortKey>("uploadedAt");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
  const [previewFile, setPreviewFile] = useState<PreviewFile>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const searchLabel = messages.searchPlaceholder;
  const sourceHref = `${pathname}${searchParams.toString() ? `?${searchParams.toString()}` : ""}`;

  const filteredDocuments = useMemo(() => {
    if (!searchQuery.trim()) return documents;
    const query = searchQuery.toLowerCase();
    return documents.filter((doc) => {
      const typeLabel = (messages.typeLabels as Record<string, string>)[doc.documentType]?.toLowerCase() || "";
      const statusLabel = (messages.statusLabels as Record<string, string>)[doc.status]?.toLowerCase() || "";
      return (
        doc.title.toLowerCase().includes(query) ||
        (doc.supplierName || "").toLowerCase().includes(query) ||
        typeLabel.includes(query) ||
        statusLabel.includes(query)
      );
    });
  }, [documents, searchQuery, messages]);

  const sortedDocuments = useMemo(() => {
    return [...filteredDocuments].sort((a, b) => {
      const result = compareValues(getSortValue(a, sortKey), getSortValue(b, sortKey));
      return sortDirection === "asc" ? result : -result;
    });
  }, [filteredDocuments, sortDirection, sortKey]);

  const totalPages = Math.max(1, Math.ceil(sortedDocuments.length / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedDocuments = useMemo(() => {
    const start = (safeCurrentPage - 1) * pageSize;
    return sortedDocuments.slice(start, start + pageSize);
  }, [sortedDocuments, safeCurrentPage, pageSize]);

  function updateSort(nextKey: SortKey) {
    if (nextKey === sortKey) {
      setSortDirection((current) => (current === "asc" ? "desc" : "asc"));
      return;
    }

    setSortKey(nextKey);
    setSortDirection(nextKey === "uploadedAt" ? "desc" : "asc");
  }

  if (documents.length === 0) {
    return (
      <div className="p-4 md:p-5">
        <div className="rounded-[1.25rem] border border-dashed border-border bg-muted p-6 text-sm text-muted-foreground">
          <p className="font-medium text-foreground">{messages.empty}</p>
          <p className="mt-1">{messages.emptyCta}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-5">
      <div className="mb-4 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            {messages.libraryTitle}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {messages.librarySubtitle}
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <svg
            className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            type="text"
            aria-label={searchLabel}
            placeholder={searchLabel}
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            className="h-10 w-full rounded-full border border-border bg-background pl-9 pr-4 text-sm outline-none transition focus:border-primary focus:ring-1 focus:ring-primary"
          />
        </div>
      </div>

      <div className="gandeo-table-shell gandeo-table-shell--documents mt-5 hidden overflow-x-auto rounded-[1.25rem] border border-border bg-card shadow-sm md:block lg:overflow-visible">
        <table className="w-full min-w-[940px] text-left text-sm">
          <thead className="gandeo-table-sticky-head border-b border-border bg-muted">
            <tr>
              <th className="px-4 py-3">
                <SortButton label={messages.documentTitle} column="title" sortKey={sortKey} sortDirection={sortDirection} onSort={updateSort} />
              </th>
              <th className="px-4 py-3">
                <SortButton label={messages.documentType} column="documentType" sortKey={sortKey} sortDirection={sortDirection} onSort={updateSort} />
              </th>
              <th className="px-4 py-3">
                <SortButton label={messages.status} column="status" sortKey={sortKey} sortDirection={sortDirection} onSort={updateSort} />
              </th>
              <th className="px-4 py-3">
                <SortButton label={messages.supplierFallback} column="supplier" sortKey={sortKey} sortDirection={sortDirection} onSort={updateSort} />
              </th>
              <th className="px-4 py-3">
                <SortButton label={messages.uploadedAt} column="uploadedAt" sortKey={sortKey} sortDirection={sortDirection} onSort={updateSort} />
              </th>
              <th className="px-4 py-3">
                <SortButton label={messages.channel} column="channel" sortKey={sortKey} sortDirection={sortDirection} onSort={updateSort} />
              </th>
              {!previewMode ? <th className="whitespace-nowrap px-4 py-3 text-right text-xs font-semibold uppercase text-muted-foreground">
                {messages.actions}
              </th> : null}
            </tr>
          </thead>
          <tbody key={`documents-desktop-page-${safeCurrentPage}`} className="gandeo-pagination-page divide-y divide-border">
            {paginatedDocuments.map((document) => {
              const documentPath = getDocumentDetailPath(
                locale,
                document.id,
                document.farmId,
                sourceHref,
              );

              return (
                <tr
                  key={document.id}
                  onClick={(e) => {
                    if (previewMode) return;
                    if ((e.target as HTMLElement).closest('button, a')) return;
                    rememberDashboardReturnContext();
                    router.push(documentPath);
                  }}
                  className={`gandeo-motion-table-row transition-colors hover:bg-muted/50 ${previewMode ? '' : 'cursor-pointer'}`}
                >
                  <td className="max-w-[220px] px-4 py-4 font-semibold text-foreground">
                    <span className="line-clamp-2">{document.title}</span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-4 text-muted-foreground">
                    {messages.typeLabels[document.documentType as DocumentType]}
                  </td>
                  <td className="whitespace-nowrap px-4 py-4">
                    <span
                      className={`inline-flex whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold ${getStatusClass(
                        document.status as DocumentStatus,
                      )}`}
                    >
                      {messages.statusLabels[document.status as DocumentStatus]}
                    </span>
                  </td>
                  <td className="max-w-[160px] px-4 py-4 text-muted-foreground">
                    <span className="line-clamp-2">
                      {document.supplierName || messages.supplierFallback}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-4 text-muted-foreground">
                    {formatDate(document.createdAt, locale)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-4 text-muted-foreground">
                    {messages.channelLabels[document.sourceChannel as SourceChannel]}
                  </td>
                  {!previewMode ? <td className="whitespace-nowrap px-4 py-4">
                    <div className="flex justify-end">
                      <DashboardContextLink
                        href={documentPath}
                        returnTo={sourceHref}
                        aria-label={messages.openDetail}
                        title={messages.openDetail}
                        className="inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-full bg-primary/10 px-4 text-sm font-semibold text-primary transition-colors hover:bg-primary/20"
                      >
                        <span>{messages.openDetail}</span>
                      </DashboardContextLink>
                    </div>
                  </td> : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div key={`documents-mobile-page-${safeCurrentPage}`} className="gandeo-pagination-page grid gap-3 md:hidden">
        {paginatedDocuments.map((document) => {
          const documentPath = getDocumentDetailPath(
            locale,
            document.id,
            document.farmId,
            sourceHref,
          );

          return (
            <article
              key={document.id}
              onClick={(e) => {
                if (previewMode) return;
                if ((e.target as HTMLElement).closest('button, a')) return;
                rememberDashboardReturnContext();
                router.push(documentPath);
              }}
              className={`rounded-[1.25rem] border border-border bg-card p-4 shadow-sm hover:bg-muted/50 transition-colors ${previewMode ? '' : 'cursor-pointer'}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="break-words font-semibold text-foreground">{document.title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {messages.typeLabels[document.documentType as DocumentType]}
                  </p>
                </div>
                <span
                  className={`inline-flex whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold ${getStatusClass(
                    document.status as DocumentStatus,
                  )}`}
                >
                  {messages.statusLabels[document.status as DocumentStatus]}
                </span>
              </div>
              <p className="mt-4 break-words text-sm text-muted-foreground">
                {formatDate(document.createdAt, locale)} ·{" "}
                {document.supplierName || messages.supplierFallback}
              </p>
              {!previewMode ? <div className="mt-4 flex justify-end">
                <DashboardContextLink
                  href={documentPath}
                  returnTo={sourceHref}
                  className="inline-flex h-9 items-center rounded-full bg-primary/10 px-4 text-sm font-medium text-primary hover:bg-primary/20 transition-colors"
                >
                  {messages.openDetail}
                </DashboardContextLink>
              </div> : null}
            </article>
          );
        })}
      </div>

      {sortedDocuments.length > 0 && totalPages > 1 ? (
        <div className="mt-4 border-t border-border pt-4">
          <DashboardPagination
            page={safeCurrentPage}
            totalPages={totalPages}
            onPageChange={setCurrentPage}
            labels={{
              previous: messages.previous,
              next: messages.next,
              pageOf: messages.pageOf,
            }}
            summary={messages.showingOf
              .replace("{start}", String((safeCurrentPage - 1) * pageSize + 1))
              .replace("{end}", String(Math.min(safeCurrentPage * pageSize, sortedDocuments.length)))
              .replace("{total}", String(sortedDocuments.length))}
            pageSizeControl={
              <label className="inline-flex items-center gap-2 whitespace-nowrap text-sm text-muted-foreground">
                <span>{messages.rowsPerPage}</span>
                <SearchableSelect
                  aria-label={messages.rowsPerPage}
                  value={pageSize}
                  readOnly
                  onValueChange={(value) => {
                    setPageSize(Number(value));
                    setCurrentPage(1);
                  }}
                  className="rounded-md border border-border bg-background px-2 py-1 text-sm outline-none"
                >
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={30}>30</option>
                </SearchableSelect>
              </label>
            }
          />
        </div>
      ) : null}
      {previewFile ? (
        <PreviewModal
          locale={locale}
          file={previewFile}
          messages={messages}
          onClose={() => setPreviewFile(null)}
        />
      ) : null}
    </div>
  );
}

function PreviewModal({
  locale,
  file,
  messages,
  onClose,
}: {
  locale: Locale;
  file: NonNullable<PreviewFile>;
  messages: Messages["dashboard"]["documentModule"];
  onClose: () => void;
}) {
  const previewType = getPreviewType(file.mimeType);
  const previewUrl = `/${locale}/documents/${file.id}`;

  return (
    <ModalPortal>
    <div
      className="fixed inset-0 z-[120] overflow-y-auto bg-foreground/45 px-3 py-4 backdrop-blur-md md:px-6 md:py-8"
      role="dialog"
      aria-modal="true"
      aria-label={messages.preview}
      onClick={onClose}
    >
      <div
        className="mx-auto w-full max-w-5xl rounded-[1.5rem] border border-border bg-card shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-foreground">
              {file.filename}
            </p>
            <p className="text-xs text-muted-foreground">{messages.preview}</p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href={`/${locale}/documents/${file.id}?download=1`}
              aria-label={messages.download}
              title={messages.download}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border text-primary hover:bg-muted"
            >
              <DownloadIcon />
            </Link>
            <button
              type="button"
              aria-label={messages.closePreview}
              title={messages.closePreview}
              onClick={onClose}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <CloseIcon />
            </button>
          </div>
        </div>
        <div className="bg-muted">
          {previewType === "pdf" ? (
            <iframe
              src={previewUrl}
              title={file.filename}
              className="h-[78vh] w-full"
            />
          ) : null}
          {previewType === "image" ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrl}
              alt={file.filename}
              className="h-[78vh] w-full object-contain"
            />
          ) : null}
          {previewType === "unsupported" ? (
            <div className="flex h-80 items-center justify-center p-6 text-sm text-muted-foreground">
              {messages.previewUnavailable}
            </div>
          ) : null}
        </div>
      </div>
    </div>
    </ModalPortal>
  );
}

function DownloadIcon() {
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
      <path d="M12 3v12" />
      <path d="m7 10 5 5 5-5" />
      <path d="M5 21h14" />
    </svg>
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
