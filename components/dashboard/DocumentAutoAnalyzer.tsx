"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

import {
  analyzeDocumentForReview,
  saveDocumentForLater,
} from "@/app/dashboard/actions";
import { ModalPortal } from "@/components/ui/ModalPortal";
import { LiquidPill, LiquidProgress, LiquidSurface } from "@/components/ui/liquid";
import type { Messages } from "@/lib/i18n/request";

type DocumentAutoAnalyzerProps = {
  documentId: string;
  shouldAutoAnalyze: boolean;
  hasFinishedExtraction: boolean;
  labels: Messages["dashboard"]["documentDetail"];
};

export function DocumentAutoAnalyzer({
  documentId,
  shouldAutoAnalyze,
  hasFinishedExtraction,
  labels,
}: DocumentAutoAnalyzerProps) {
  const router = useRouter();
  const started = useRef(false);
  const [isPending, startTransition] = useTransition();
  const [isSavingForLater, startSaveTransition] = useTransition();
  const [running, setRunning] = useState(false);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);
  const [processingStage, setProcessingStage] = useState<"read" | "draft">("read");
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    if (!shouldAutoAnalyze || hasFinishedExtraction || started.current) {
      return;
    }

    started.current = true;
    setRunning(true);
    startTransition(async () => {
      let hadError = false;
      try {
        const result = await analyzeDocumentForReview(documentId);

        if (!result.ok) {
          hadError = true;
          setErrorCode(result.error);
        } else {
          setCompleted(true);
          void import("canvas-confetti").then(({ default: confetti }) => {
            confetti({
              particleCount: 120,
              spread: 80,
              origin: { y: 0.55 },
              colors: ["#10b981", "#3b82f6", "#f59e0b", "#6366f1"],
              disableForReducedMotion: true,
              zIndex: 200,
            });
          });
        }
      } catch {
        hadError = true;
        setErrorCode("analysisFailed");
      } finally {
        setRunning(false);
      }

      const url = new URL(window.location.href);
      url.searchParams.delete("autoAnalyze");
      window.history.replaceState(null, "", `${url.pathname}${url.search}`);
      if (!hadError) {
        window.setTimeout(() => {
          setCompleted(false);
          router.refresh();
        }, 900);
      }
    });
  }, [documentId, hasFinishedExtraction, router, shouldAutoAnalyze]);

  const isRunning = running || isPending;

  function handleSaveForLater() {
    startSaveTransition(async () => {
      try {
        const result = await saveDocumentForLater(documentId);

        if (!result.ok) {
          setErrorCode("saveForLaterFailed");
          return;
        }

        const url = new URL(window.location.href);
        url.searchParams.delete("autoAnalyze");
        url.searchParams.set("documentMessage", "analysisDeferred");
        router.replace(`${url.pathname}${url.search}`, { scroll: false });
      } catch {
        setErrorCode("saveForLaterFailed");
      }
    });
  }

  useEffect(() => {
    if (!isRunning || errorCode || shouldReduceMotion) {
      return;
    }

    const timeout = window.setTimeout(() => setProcessingStage("draft"), 1800);
    return () => window.clearTimeout(timeout);
  }, [errorCode, isRunning, shouldReduceMotion]);

  if (!shouldAutoAnalyze && !isRunning && !errorCode) {
    return null;
  }

  const errorMessages: Record<string, string> = {
    unsupportedReadFormat: labels.unsupportedReadFormat,
    readFailed: labels.readFailed,
    insufficientText: labels.insufficientText,
    missingAiKey: labels.missingAiKey,
    missingReaderKey: labels.missingReaderKey,
    modelNoResponse: labels.modelNoResponse,
    modelResponseTooLong: labels.modelResponseTooLong,
    invalidResponse: labels.invalidResponse,
    insufficientInformation: labels.insufficientInformation,
    pendingDraft: labels.pendingDraft,
    providerError: labels.providerError,
    providerCreditsExhausted: labels.providerCreditsExhausted,
    providerAuthError: labels.providerAuthError,
    analysisFailed: labels.analysisFailed,
    saveForLaterFailed: labels.processingModalSaveForLaterError,
  };

  const title = isRunning
    ? labels.processingModalTitle
    : completed
      ? labels.processingModalDoneTitle
      : errorCode
        ? labels.processingModalErrorTitle
        : labels.autoAnalyzeTitle;
  const text = isRunning
    ? labels.processingModalText
    : completed
      ? labels.processingModalDoneText
      : errorCode
        ? labels.processingModalErrorText
        : labels.autoAnalyzeQueued;
  const stageLabel =
    processingStage === "read" ? labels.processingStepRead : labels.processingStepDraft;
  const readStepState = completed
    ? "done"
    : isRunning
      ? processingStage === "draft"
        ? "done"
        : "current"
      : "pending";
  const draftStepState = completed
    ? "done"
    : isRunning && processingStage === "draft"
      ? "current"
      : "pending";

  return (
    <ModalPortal>
      <div
        aria-live="polite"
        className="fixed inset-0 z-[120] overflow-y-auto bg-background/88 px-4 py-8 backdrop-blur-md"
      >
        <LiquidSurface className="mx-auto w-full max-w-xl rounded-[1.5rem] bg-card shadow-2xl shadow-primary/10 dark:shadow-none">
          <div className="border-b border-border px-6 py-5">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
              {labels.processingModalEyebrow}
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-foreground">
              <AnimatePresence initial={false} mode="wait">
                <motion.span
                  key={title}
                  animate={{ opacity: 1, y: 0 }}
                  className="block"
                  exit={shouldReduceMotion ? undefined : { opacity: 0, y: -6 }}
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 6 }}
                  transition={{ duration: shouldReduceMotion ? 0 : 0.24, ease: "easeOut" }}
                >
                  {title}
                </motion.span>
              </AnimatePresence>
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              <AnimatePresence initial={false} mode="wait">
                <motion.span
                  key={`${text}-${stageLabel}`}
                  animate={{ opacity: 1, y: 0 }}
                  className="block"
                  exit={shouldReduceMotion ? undefined : { opacity: 0, y: -5 }}
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 5 }}
                  transition={{ duration: shouldReduceMotion ? 0 : 0.22, ease: "easeOut" }}
                >
                  {text}
                </motion.span>
              </AnimatePresence>
            </p>
          </div>

          <div className="p-6">
            <LiquidProgress
              state={errorCode ? 'error' : completed ? 'success' : 'running'}
              label={title}
              showMarker={false}
              className="mt-1 justify-center text-center"
            >
              <AnimatePresence initial={false} mode="wait">
                <motion.span
                  key={stageLabel}
                  animate={{ opacity: 1, y: 0 }}
                  className="inline-flex items-center gap-1 text-sm font-semibold text-foreground"
                  exit={shouldReduceMotion ? undefined : { opacity: 0, y: -4 }}
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 4 }}
                  transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: "easeOut" }}
                >
                  {stageLabel}
                  {isRunning ? (
                    <motion.span
                      aria-hidden="true"
                      animate={shouldReduceMotion ? undefined : { opacity: [0.35, 1, 0.35] }}
                      transition={shouldReduceMotion ? undefined : { duration: 1.2, repeat: Infinity }}
                    >
                      …
                    </motion.span>
                  ) : null}
                </motion.span>
              </AnimatePresence>
            </LiquidProgress>

            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <ProcessStep
                label={labels.processingStepUpload}
                state="done"
              />
              <ProcessStep
                label={labels.processingStepRead}
                state={readStepState}
              />
              <ProcessStep
                label={labels.processingStepDraft}
                state={draftStepState}
              />
            </div>

            {errorCode ? (
              <div className="mt-6 rounded-2xl border border-danger/30 bg-danger-muted p-4 text-sm text-danger">
                <p className="font-semibold">
                  {errorMessages[errorCode] ?? labels.analysisFailed}
                </p>
                <p className="mt-1">{labels.manualComplete}</p>
                {errorCode !== "saveForLaterFailed" ? (
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={handleSaveForLater}
                      disabled={isSavingForLater}
                      aria-busy={isSavingForLater}
                      className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-ring"
                    >
                      {isSavingForLater
                        ? labels.processingModalSavingForLater
                        : labels.processingModalSaveForLater}
                    </button>
                    <button
                      type="button"
                      onClick={() => setErrorCode(null)}
                      className="rounded-full bg-card px-4 py-2 text-sm font-semibold text-danger transition-colors hover:bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                    >
                      {labels.processingModalClose}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setErrorCode(null)}
                    className="mt-4 rounded-full bg-card px-4 py-2 text-sm font-semibold text-danger transition-colors hover:bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                  >
                    {labels.processingModalClose}
                  </button>
                )}
              </div>
            ) : (
              <p className="mt-6 rounded-2xl border border-border bg-muted px-4 py-3 text-center text-sm text-muted-foreground">
                {labels.processingModalHint}
              </p>
            )}
          </div>
        </LiquidSurface>
      </div>
    </ModalPortal>
  );
}

function ProcessStep({
  label,
  state,
}: {
  label: string;
  state: "done" | "current" | "pending";
}) {
  return (
    <LiquidPill
      active={state === 'current'}
      tone={state === 'done' ? 'success' : state === 'pending' ? 'muted' : 'primary'}
      className="justify-center rounded-2xl px-4 py-3 text-center text-sm font-semibold"
    >
      {label}
    </LiquidPill>
  );
}
