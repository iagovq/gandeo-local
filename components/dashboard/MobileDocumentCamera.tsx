"use client";

import { createPortal } from "react-dom";
import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";

import type { Messages } from "@/lib/i18n/request";

type CameraLabels = Messages["dashboard"]["documentModule"]["camera"];
type FacingMode = "environment" | "user";
type CameraStatus = "idle" | "starting" | "ready" | "error";
type CameraPermissionState = PermissionState | "unknown";
type CameraViewState = "closed" | "open" | "review" | "closing";

const CAMERA_CLOSE_ANIMATION_MS = 320;

type MobileDocumentCameraProps = {
  labels: CameraLabels;
  onCapture: (file: File) => void;
};

async function requestCameraStream(mode: FacingMode) {
  const preferredConstraints: MediaStreamConstraints = {
    audio: false,
    video: {
      facingMode: { ideal: mode },
      width: { ideal: 1920 },
      height: { ideal: 1080 },
    },
  };

  try {
    return await navigator.mediaDevices.getUserMedia(preferredConstraints);
  } catch (error) {
    // Some browsers expose a camera but reject ideal facing/size constraints.
    // Retry with the browser's safest camera selection so a device can still
    // show the native permission prompt and open the capture surface.
    const errorName = error instanceof DOMException ? error.name : "";
    if (errorName !== "OverconstrainedError" && errorName !== "NotFoundError") {
      throw error;
    }

    return navigator.mediaDevices.getUserMedia({ audio: false, video: true });
  }
}

export function MobileDocumentCamera({
  labels,
  onCapture,
}: MobileDocumentCameraProps) {
  const [cameraViewState, setCameraViewState] = useState<CameraViewState>("closed");
  const [facingMode, setFacingMode] = useState<FacingMode>("environment");
  const [isTorchOn, setIsTorchOn] = useState(false);
  const [isTorchAvailable, setIsTorchAvailable] = useState(false);
  const [status, setStatus] = useState<CameraStatus>("idle");
  const [permissionState, setPermissionState] = useState<CameraPermissionState>("unknown");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [capturedFile, setCapturedFile] = useState<File | null>(null);
  const [capturedPreviewUrl, setCapturedPreviewUrl] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const requestIdRef = useRef(0);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const isOpen = cameraViewState !== "closed";
  const isClosing = cameraViewState === "closing";
  const isReview = cameraViewState === "review";

  const stopActiveStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const stopStream = useCallback(() => {
    requestIdRef.current += 1;
    stopActiveStream();
    setIsTorchOn(false);
    setIsTorchAvailable(false);
    setStatus("idle");
  }, [stopActiveStream]);

  const clearCapturedPreview = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }

    setCapturedFile(null);
    setCapturedPreviewUrl(null);
  }, []);

  const setCapturedPreview = useCallback((file: File) => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
    }

    const previewUrl = URL.createObjectURL(file);
    previewUrlRef.current = previewUrl;
    setCapturedFile(file);
    setCapturedPreviewUrl(previewUrl);
  }, []);

  const startCamera = useCallback(
    async (mode: FacingMode) => {
      const requestId = ++requestIdRef.current;
      stopActiveStream();
      setStatus("starting");
      setErrorMessage(null);
      // Keep the browser permission request attached to the user's camera
      // action. Checking Permissions API state is only informative; it never
      // opens the native permission prompt by itself.
      setPermissionState("prompt");

      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== "function"
      ) {
        setStatus("error");
        setErrorMessage(
          typeof window !== "undefined" && !window.isSecureContext
            ? labels.secureContext
            : labels.unsupported,
        );
        return;
      }

      try {
        const stream = await requestCameraStream(mode);

        if (requestId !== requestIdRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;
        const track = stream.getVideoTracks()[0];
        const capabilities = track?.getCapabilities?.() as
          | (MediaTrackCapabilities & { torch?: boolean })
          | undefined;
        setIsTorchAvailable(Boolean(capabilities?.torch));
        setIsTorchOn(false);

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }

        setStatus("ready");
      } catch (error) {
        if (requestId !== requestIdRef.current) {
          return;
        }

        setStatus("error");
        const errorName = error instanceof DOMException ? error.name : "";
        const isInsecureContext = typeof window !== "undefined" && !window.isSecureContext;
        const isPermissionError = errorName === "NotAllowedError";
        const isSecurityError = errorName === "SecurityError";
        setPermissionState(isPermissionError || isSecurityError ? "denied" : "unknown");
        setErrorMessage(
          isInsecureContext || isSecurityError
            ? labels.secureContext
            : isPermissionError
            ? labels.permissionDenied
            : errorName === "NotFoundError"
              ? labels.unsupported
              : labels.captureError,
        );
      }
    },
    [labels.captureError, labels.permissionDenied, labels.secureContext, labels.unsupported, stopActiveStream],
  );

  const closeCamera = useCallback(() => {
    if (closeTimerRef.current !== null) {
      clearTimeout(closeTimerRef.current);
    }

    stopStream();
    setCameraViewState("closing");

    const shouldReduceMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    closeTimerRef.current = setTimeout(
      () => {
        closeTimerRef.current = null;
        clearCapturedPreview();
        setCameraViewState("closed");
      },
      shouldReduceMotion ? 0 : CAMERA_CLOSE_ANIMATION_MS,
    );
  }, [clearCapturedPreview, stopStream]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        clearTimeout(closeTimerRef.current);
      }
      clearCapturedPreview();
    };
  }, [clearCapturedPreview]);

  useEffect(() => {
    if (
      !isOpen ||
      cameraViewState !== "open" ||
      status === "starting" ||
      typeof navigator === "undefined" ||
      !navigator.permissions ||
      typeof navigator.permissions.query !== "function"
    ) {
      return;
    }

    let disposed = false;
    let permissionStatus: PermissionStatus | null = null;
    let handlePermissionChange: (() => void) | null = null;

    const readPermission = async () => {
      try {
        const nextPermissionStatus = await navigator.permissions.query({
          name: "camera" as PermissionName,
        });

        if (disposed) {
          return;
        }

        permissionStatus = nextPermissionStatus;
        setPermissionState(nextPermissionStatus.state);
        handlePermissionChange = () => setPermissionState(nextPermissionStatus.state);
        nextPermissionStatus.addEventListener("change", handlePermissionChange);
      } catch {
        if (!disposed) {
          setPermissionState("unknown");
        }
      }
    };

    void readPermission();

    return () => {
      disposed = true;
      if (permissionStatus && handlePermissionChange) {
        permissionStatus.removeEventListener("change", handlePermissionChange);
      }
    };
  }, [cameraViewState, isOpen, status]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const previousDocumentOverflow = document.documentElement.style.overflow;
    const previousDocumentOverscrollBehavior = document.documentElement.style.overscrollBehavior;
    const previousOverflow = document.body.style.overflow;
    const previousBodyOverscrollBehavior = document.body.style.overscrollBehavior;
    document.documentElement.style.overflow = "hidden";
    document.documentElement.style.overscrollBehavior = "none";
    document.body.style.overflow = "hidden";
    document.body.style.overscrollBehavior = "none";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeCamera();
      }
    };

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.documentElement.style.overflow = previousDocumentOverflow;
      document.documentElement.style.overscrollBehavior = previousDocumentOverscrollBehavior;
      document.body.style.overflow = previousOverflow;
      document.body.style.overscrollBehavior = previousBodyOverscrollBehavior;
      document.removeEventListener("keydown", handleKeyDown);
      stopStream();
    };
  }, [closeCamera, isOpen, stopStream]);

  useEffect(() => {
    if (!isOpen || status !== "ready" || !videoRef.current || !streamRef.current) {
      return;
    }

    videoRef.current.srcObject = streamRef.current;
    void videoRef.current.play().catch(() => undefined);
  }, [isOpen, status]);

  const requestCamera = useCallback(() => {
    // This callback is called only from a user action. Keeping the native
    // getUserMedia call on this path lets the browser show its permission UI.
    setPermissionState("prompt");
    void startCamera(facingMode);
  }, [facingMode, startCamera]);

  const handleOpen = () => {
    if (closeTimerRef.current !== null) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }

    clearCapturedPreview();
    setCameraViewState("open");
    // Start directly from the opening click. Browsers only show their native
    // camera prompt when getUserMedia is reached from a user gesture.
    setPermissionState("prompt");
    void startCamera(facingMode);
  };

  const handleRetake = () => {
    clearCapturedPreview();
    setCameraViewState("open");
    setPermissionState("prompt");
    void startCamera(facingMode);
  };

  const handleUsePhoto = () => {
    if (!capturedFile) {
      return;
    }

    onCapture(capturedFile);
    closeCamera();
  };

  const handleSwitchCamera = () => {
    const nextMode: FacingMode = facingMode === "environment" ? "user" : "environment";
    setFacingMode(nextMode);
    void startCamera(nextMode);
  };

  const handleToggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !isTorchAvailable) {
      return;
    }

    const nextTorchState = !isTorchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: nextTorchState }],
      } as unknown as MediaTrackConstraints);
      setIsTorchOn(nextTorchState);
    } catch {
      setErrorMessage(labels.captureError);
    }
  };

  const handleCapture = () => {
    const video = videoRef.current;
    if (!video || status !== "ready" || !video.videoWidth || !video.videoHeight) {
      setErrorMessage(labels.captureError);
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setErrorMessage(labels.captureError);
          return;
        }

        const file = new File([blob], `gandeo-document-${Date.now()}.jpg`, {
          type: "image/jpeg",
        });
        setCapturedPreview(file);
        stopStream();
        setCameraViewState("review");
      },
      "image/jpeg",
      0.92,
    );
  };

  const cameraPanel = isOpen ? (
    <div
      aria-label={isReview ? labels.reviewTitle : labels.title}
      aria-modal="true"
      className={`gandeo-camera-viewport fixed inset-0 z-[500] flex h-[100dvh] touch-action-none overscroll-none items-end bg-black/70 backdrop-blur-sm transition-opacity duration-300 ease-out motion-reduce:duration-0 motion-reduce:transition-none md:hidden ${
        isClosing ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
      data-camera-phase={cameraViewState}
      role="dialog"
    >
      <section
        className={`relative h-[100dvh] min-h-[100svh] w-full origin-bottom overflow-hidden bg-[#0b1210] shadow-[0_-18px_60px_rgba(0,0,0,0.4)] transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:duration-0 motion-reduce:transition-none ${
          isClosing ? "translate-y-[4%] scale-[0.985] opacity-80" : "translate-y-0 scale-100 opacity-100"
        }`}
        data-camera-photo-review={isReview ? "true" : undefined}
        data-camera-permission-state={permissionState}
      >
        {isReview && capturedPreviewUrl ? (
          <Image
            alt={labels.reviewTitle}
            className="object-contain"
            fill
            src={capturedPreviewUrl}
            sizes="100vw"
            unoptimized
          />
        ) : (
          <video
            ref={videoRef}
            autoPlay
            className="absolute inset-0 h-full w-full object-cover"
            muted
            playsInline
          />
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/55 via-transparent to-black/75" />
        <div
          className="pointer-events-none absolute inset-x-0 top-0 px-6 pt-[clamp(8.5rem,13dvh,10.5rem)] text-balance text-center text-sm font-medium leading-5 text-white/85"
          data-camera-guidance
        >
          {isReview
            ? labels.reviewHint
            : status === "starting"
              ? labels.initializing
              : labels.hint}
        </div>

        <header className="absolute inset-x-0 top-0 flex items-center justify-between gap-4 px-6 pb-4 pt-[calc(1.25rem+env(safe-area-inset-top))] text-white">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/65">
              Gandeo
            </p>
            <h2 className="mt-1 text-lg font-semibold">
              {isReview ? labels.reviewTitle : labels.title}
            </h2>
          </div>
          <button
            aria-label={labels.close}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/20 bg-black/25 text-white transition hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            onClick={closeCamera}
            type="button"
          >
            <CloseIcon />
          </button>
        </header>

        {!isReview && status === "error" && errorMessage ? (
          <div
            aria-live="assertive"
            className="absolute inset-x-6 top-1/2 -translate-y-1/2 rounded-2xl border border-red-200/30 bg-black/75 px-4 py-4 text-center text-sm text-white"
          >
            <p>{errorMessage}</p>
            <button
              data-camera-permission-action="request"
              className="mt-3 rounded-full border border-white/25 px-4 py-2 text-xs font-semibold text-white transition hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              onClick={requestCamera}
              type="button"
            >
              {labels.retryPermission}
            </button>
          </div>
        ) : null}

        {isReview ? (
          <div className="absolute inset-x-0 bottom-0 grid grid-cols-2 gap-3 px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-6">
            <button
              className="inline-flex min-h-12 items-center justify-center rounded-2xl border border-white/25 bg-black/30 px-4 text-sm font-semibold text-white transition hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary motion-reduce:transition-none"
              onClick={handleRetake}
              type="button"
            >
              {labels.retake}
            </button>
            <button
              className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/20 transition hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary motion-reduce:transition-none"
              onClick={handleUsePhoto}
              type="button"
            >
              {labels.usePhoto}
            </button>
          </div>
        ) : (
          <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-5 px-7 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-6 text-white">
            <button
              aria-label={isTorchOn ? labels.flashOff : labels.flashOn}
              className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-white/20 bg-black/30 text-white transition hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              disabled={!isTorchAvailable || status !== "ready"}
              onClick={() => void handleToggleTorch()}
              type="button"
            >
              <FlashIcon active={isTorchOn} />
            </button>
            <button
              aria-label={labels.capture}
              className="inline-flex h-[4.75rem] w-[4.75rem] items-center justify-center rounded-full border-[5px] border-white bg-white/20 shadow-[0_0_0_5px_rgba(0,0,0,0.2)] transition hover:scale-105 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              disabled={status !== "ready"}
              onClick={handleCapture}
              type="button"
            >
              <span className="h-14 w-14 rounded-full bg-white" />
            </button>
            <button
              aria-label={labels.switchCamera}
              className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-white/20 bg-black/30 text-white transition hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              disabled={status === "starting"}
              onClick={handleSwitchCamera}
              type="button"
            >
              <SwitchCameraIcon />
            </button>
          </div>
        )}
      </section>
    </div>
  ) : null;

  return (
    <>
      <button
        data-camera-permission-action="open"
        className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-primary/35 bg-primary/10 px-4 py-3 text-sm font-semibold text-foreground transition hover:border-primary hover:bg-primary/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary md:hidden"
        onClick={handleOpen}
        type="button"
      >
        <CameraIcon />
        {labels.open}
      </button>
      {cameraPanel && typeof document !== "undefined"
        ? createPortal(cameraPanel, document.body)
        : null}
    </>
  );
}

function CameraIcon() {
  return (
    <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24">
      <path
        d="M8.5 6.5 10 4h4l1.5 2.5H19A2 2 0 0 1 21 8.5v8A2 2 0 0 1 19 18.5H5a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h3.5Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
      <circle cx="12" cy="12.5" r="3.25" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24">
      <path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeLinecap="round" strokeWidth="2" />
    </svg>
  );
}

function FlashIcon({ active }: { active: boolean }) {
  return (
    <svg aria-hidden="true" className="h-5 w-5" fill={active ? "currentColor" : "none"} viewBox="0 0 24 24">
      <path d="m13 2-8 11h6l-1 9 8-11h-6l1-9Z" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.7" />
    </svg>
  );
}

function SwitchCameraIcon() {
  return (
    <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24">
      <path d="M20 8a8 8 0 0 0-13.5-2L5 7.5M4 4v3.5h3.5M4 16a8 8 0 0 0 13.5 2l1.5-1.5M20 20v-3.5h-3.5" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
      <path d="M8 10h8v5H8z" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.5" />
    </svg>
  );
}
