"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

import { uploadDocument } from "@/app/dashboard/actions";
import { MobileDocumentCamera } from "@/components/dashboard/MobileDocumentCamera";
import { useOfflineSync } from "@/components/offline/OfflineSyncProvider";
import { ModalPortal } from "@/components/ui/ModalPortal";
import { LiquidCluster, LiquidPill, LiquidProgress, LiquidSurface } from "@/components/ui/liquid";
import type { Locale } from "@/lib/i18n/config";
import type { Messages } from "@/lib/i18n/request";

const maxFileSizeBytes = 10 * 1024 * 1024;
const allowedMimeTypes = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/csv",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
]);
const allowedExtensions = new Set([
  ".pdf",
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".doc",
  ".docx",
  ".csv",
  ".xls",
  ".xlsx",
  ".ppt",
  ".pptx",
]);
const acceptedFileTypes =
  ".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.csv,.xls,.xlsx,.ppt,.pptx,application/pdf,image/jpeg,image/png,image/webp,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation";

type DocumentUploadFormProps = {
  locale: Locale;
  farmId: string;
  messages: Messages["dashboard"]["documentModule"];
  processingLabels: Messages["dashboard"]["documentDetail"];
};

type DocumentUploadState = "idle" | "uploading" | "queued-offline" | "analysis-pending-connection";

export function DocumentUploadForm({
  locale,
  farmId,
  messages,
  processingLabels,
}: DocumentUploadFormProps) {
  const { isOnline, queueOfflineMutation } = useOfflineSync();
  const [fileError, setFileError] = useState<string | null>(null);
  const [submissionMessage, setSubmissionMessage] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadState, setUploadState] = useState<DocumentUploadState>("idle");
  const [isCameraSubmitting, setIsCameraSubmitting] = useState(false);
  const [cameraUploadStage, setCameraUploadStage] = useState<CameraUploadStage>("upload");
  const formRef = useRef<HTMLFormElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    if (!isCameraSubmitting || !isSubmitting || shouldReduceMotion) {
      return;
    }

    const readTimeout = window.setTimeout(() => setCameraUploadStage("read"), 800);
    const draftTimeout = window.setTimeout(() => setCameraUploadStage("draft"), 1800);

    return () => {
      window.clearTimeout(readTimeout);
      window.clearTimeout(draftTimeout);
    };
  }, [isCameraSubmitting, isSubmitting, shouldReduceMotion]);

  function getFileError(file: File | undefined) {
    if (!file) {
      return null;
    }

    const extension = file.name
      .slice(file.name.lastIndexOf("."))
      .toLowerCase();

    if (file.size > maxFileSizeBytes) {
      return messages.fileTooLarge;
    }

    if (
      !allowedExtensions.has(extension) ||
      (file.type && !allowedMimeTypes.has(file.type))
    ) {
      return messages.fileTypeNotAllowed;
    }

    return null;
  }

  function formatFileSize(sizeBytes: number) {
    if (sizeBytes < 1024 * 1024) {
      return `${Math.max(1, Math.round(sizeBytes / 1024))} KB`;
    }

    return `${(sizeBytes / 1024 / 1024).toFixed(1)} MB`;
  }

  function updateSelectedFile(file: File | undefined, form: HTMLFormElement | null) {
    setSelectedFile(file ?? null);
    const error = getFileError(file);
    setFileError(error);
    setSubmissionMessage(null);

    if (file && !error) {
      if (!isOnline) {
        setUploadState("queued-offline");
        setIsCameraSubmitting(false);
      } else {
        setUploadState("uploading");
        setIsSubmitting(true);
      }
      form?.requestSubmit();
    } else {
      setIsCameraSubmitting(false);
      setUploadState("idle");
    }
  }

  function assignFileToInput(file: File) {
    if (!inputRef.current || typeof DataTransfer === "undefined") {
      return false;
    }

    const transfer = new DataTransfer();
    transfer.items.add(file);
    inputRef.current.files = transfer.files;
    return true;
  }

  function handleCapturedFile(file: File) {
    if (!assignFileToInput(file)) {
      setIsCameraSubmitting(false);
      setSelectedFile(null);
      setFileError(messages.fileRequired);
      return;
    }

    setCameraUploadStage("upload");
    setIsCameraSubmitting(true);
    updateSelectedFile(file, formRef.current);
  }

  return (
    <form
      action={uploadDocument}
      className="grid gap-3"
      ref={formRef}
      onSubmit={(event) => {
        if (fileError) {
          event.preventDefault();
          setIsCameraSubmitting(false);
          setUploadState("idle");
          return;
        }

        if (process.env.NEXT_PUBLIC_GANDEO_DESKTOP !== '1' && (!isOnline || !navigator.onLine)) {
          event.preventDefault();
          const file = inputRef.current?.files?.[0] ?? selectedFile;
          if (!file) {
            setIsCameraSubmitting(false);
            setFileError(messages.fileRequired);
            return;
          }

          setIsSubmitting(true);
          setUploadState("analysis-pending-connection");
          void queueOfflineMutation({
            operation: "document.upload",
            farmId,
            payload: {
              locale,
              documentType: "unknown",
              title: "",
              notes: "",
            },
            file,
          })
            .then(() => {
              setIsSubmitting(false);
              setIsCameraSubmitting(false);
              setUploadState("queued-offline");
              setSubmissionMessage(messages.offlineQueued);
            })
            .catch(() => {
              setIsSubmitting(false);
              setIsCameraSubmitting(false);
              setUploadState("idle");
              setFileError(messages.uploadError);
            });
          return;
        }

        setIsSubmitting(true);
        setUploadState("uploading");
      }}
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="farmId" value={farmId} />
      <input type="hidden" name="documentType" value="unknown" />
      <input type="hidden" name="title" value="" />
      <input type="hidden" name="notes" value="" />
      <div className="md:hidden">
        <MobileDocumentCamera
          labels={messages.camera}
          onCapture={handleCapturedFile}
        />
      </div>
      <LiquidSurface
        className={`rounded-[1.75rem] ${isDragging ? 'border-primary bg-accent/15 shadow-xl shadow-primary/10' : 'border-primary/35 bg-card'}`}
        interactive
        data-liquid-state={fileError ? 'error' : uploadState === 'queued-offline' ? 'queued-offline' : isSubmitting ? 'submitting' : isDragging ? 'dragging' : 'idle'}
      >
        <label
          data-analytics-event="document_upload_select"
          data-analytics-label="dashboard_dropzone"
          className="group flex min-h-72 cursor-pointer flex-col items-center justify-center rounded-[1.75rem] border-2 border-dashed border-transparent px-5 py-10 text-center transition-all hover:border-primary/60 hover:bg-accent/10"
          onDragOver={(event) => {
            event.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setIsDragging(false);
            const file = event.dataTransfer.files?.[0];

            if (!file) {
              return;
            }

            const input = inputRef.current;
            const form = event.currentTarget.closest("form");
            const transfer = new DataTransfer();
            transfer.items.add(file);

            if (input) {
              input.files = transfer.files;
            }

            updateSelectedFile(file, form);
          }}
        >
          <LiquidCluster className="mb-5" expanded={isDragging} filter={isDragging}>
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-primary/15 transition-transform group-hover:-translate-y-0.5">
              <UploadIcon />
            </span>
          </LiquidCluster>
          <span className="text-xl font-bold tracking-tight text-foreground">
            {messages.autoAnalyzeTitle}
          </span>
          <span className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground text-center">
            {messages.autoAnalyzeText}
          </span>
          <p className="mt-6 text-center text-xs text-muted-foreground">
            {messages.maxFileSizeHelp}
          </p>
          <span className="mt-6 inline-flex rounded-full bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground transition-opacity group-hover:opacity-90">
            {uploadState === 'queued-offline' ? messages.offlineQueued : isSubmitting ? messages.uploadedPreparing : messages.uploadAndAnalyze}
          </span>
          <input
            required
            ref={inputRef}
            type="file"
            name="file"
            accept={acceptedFileTypes}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              updateSelectedFile(file, event.currentTarget.form);
            }}
            className="sr-only"
          />
          {selectedFile && !fileError ? (
            <span className="mt-3 block rounded-xl border border-border bg-muted px-3 py-2 text-xs text-muted-foreground">
              <span className="font-semibold text-foreground">
                {messages.selectedFile}
              </span>{" "}
              {selectedFile.name}
              <br />
              <span className="font-semibold text-foreground">
                {messages.fileSize}
              </span>{" "}
              {formatFileSize(selectedFile.size)}
            </span>
          ) : null}
          {fileError ? (
            <span className="mt-2 block text-sm text-danger">{fileError}</span>
          ) : null}
          {submissionMessage ? (
            <span role="status" className="mt-2 block text-sm font-medium text-primary">
              {submissionMessage}
            </span>
          ) : null}
          {uploadState === "analysis-pending-connection" ? (
            <span role="status" className="mt-2 block text-sm font-medium text-primary">
              {messages.analysisPendingConnection}
            </span>
          ) : null}
        </label>
      </LiquidSurface>

      {isCameraSubmitting && isSubmitting && isOnline ? (
        <CameraUploadFeedback
          labels={processingLabels}
          stage={cameraUploadStage}
          shouldReduceMotion={shouldReduceMotion}
        />
      ) : null}

    </form>
  );
}

type CameraUploadStage = "upload" | "read" | "draft";

function CameraUploadFeedback({
  labels,
  stage,
  shouldReduceMotion,
}: {
  labels: Messages["dashboard"]["documentDetail"];
  stage: CameraUploadStage;
  shouldReduceMotion: boolean | null;
}) {
  const stageLabel = stage === "upload"
    ? labels.processingStepUpload
    : stage === "read"
      ? labels.processingStepRead
      : labels.processingStepDraft;
  const readStepState = stage === "upload" ? "pending" : stage === "read" ? "current" : "done";
  const draftStepState = stage === "draft" ? "current" : "pending";

  return (
    <AnimatePresence initial={false}>
      <ModalPortal lockScroll={false}>
        <motion.div
          aria-live="polite"
          aria-busy="true"
          className="gandeo-modal-backdrop fixed inset-0 z-[130] flex touch-none items-start justify-center overflow-y-auto overscroll-none bg-background/90 px-4 py-8 backdrop-blur-md"
          data-camera-upload-feedback="true"
          initial={shouldReduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={shouldReduceMotion ? undefined : { opacity: 0 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.18, ease: "easeOut" }}
        >
          <motion.div
            className="w-full max-w-xl"
            initial={shouldReduceMotion ? false : { opacity: 0, y: 12, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={shouldReduceMotion ? undefined : { opacity: 0, y: 8, scale: 0.99 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}
          >
            <LiquidSurface className="rounded-[1.5rem] bg-card shadow-2xl shadow-primary/10 dark:shadow-none">
              <div className="border-b border-border px-6 py-5">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
                  {labels.processingModalEyebrow}
                </p>
                <h2 className="mt-2 text-2xl font-bold tracking-tight text-foreground">
                  {labels.processingModalTitle}
                </h2>
                <AnimatePresence initial={false} mode="wait">
                  <motion.p
                    key={stageLabel}
                    className="mt-2 text-sm leading-6 text-muted-foreground"
                    initial={shouldReduceMotion ? false : { opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={shouldReduceMotion ? undefined : { opacity: 0, y: -5 }}
                    transition={{ duration: shouldReduceMotion ? 0 : 0.22, ease: "easeOut" }}
                  >
                    {labels.processingModalText}
                  </motion.p>
                </AnimatePresence>
              </div>

              <div className="p-6">
                <LiquidProgress
                  state="running"
                  label={labels.processingModalTitle}
                  showMarker={false}
                  className="justify-center text-center"
                >
                  <AnimatePresence initial={false} mode="wait">
                    <motion.span
                      key={stageLabel}
                      className="inline-flex items-center justify-center gap-1 text-base font-semibold text-foreground"
                      initial={shouldReduceMotion ? false : { opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={shouldReduceMotion ? undefined : { opacity: 0, y: -4 }}
                      transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: "easeOut" }}
                    >
                      {stageLabel}
                      <motion.span
                        aria-hidden="true"
                        animate={shouldReduceMotion ? undefined : { opacity: [0.35, 1, 0.35] }}
                        transition={shouldReduceMotion ? undefined : { duration: 1.2, repeat: Infinity }}
                      >
                        …
                      </motion.span>
                    </motion.span>
                  </AnimatePresence>
                </LiquidProgress>

                <div className="mt-5 grid gap-3 sm:grid-cols-3">
                  <UploadProcessStep label={labels.processingStepUpload} state="done" />
                  <UploadProcessStep label={labels.processingStepRead} state={readStepState} />
                  <UploadProcessStep label={labels.processingStepDraft} state={draftStepState} />
                </div>

                <p className="mt-6 rounded-2xl border border-border bg-muted px-4 py-3 text-center text-sm text-muted-foreground">
                  {labels.processingModalHint}
                </p>
              </div>
            </LiquidSurface>
          </motion.div>
        </motion.div>
      </ModalPortal>
    </AnimatePresence>
  );
}

function UploadProcessStep({
  label,
  state,
}: {
  label: string;
  state: "done" | "current" | "pending";
}) {
  return (
    <LiquidPill
      active={state === "current"}
      tone={state === "done" ? "success" : state === "pending" ? "muted" : "primary"}
      className="justify-center rounded-2xl px-4 py-3 text-center text-sm font-semibold"
    >
      {label}
    </LiquidPill>
  );
}

function UploadIcon() {
  return (
    <svg
      aria-hidden="true"
      className="h-6 w-6"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 24 24"
    >
      <path d="M12 3v12" />
      <path d="m17 8-5-5-5 5" />
      <path d="M5 21h14" />
    </svg>
  );
}
