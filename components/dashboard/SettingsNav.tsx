"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, ChevronLeft, ChevronRight, Globe, Terminal, Trash2 } from "lucide-react";
import type { Locale } from "@/lib/i18n/config";
import { localizePath } from "@/lib/i18n/navigation";
import type { Messages } from "@/lib/i18n/request";
import {
  DEFAULT_SETTINGS_NAV_POSITION,
  SETTINGS_NAV_POSITION_CHANGE_EVENT,
  SETTINGS_NAV_POSITION_STORAGE_KEY,
  readSettingsNavPosition,
} from "@/lib/settings/settings-nav-position.mjs";

type SettingsNavProps = {
  locale: Locale;
  farmId?: string;
  labels: Messages["dashboard"]["settings"]["tabs"];
  mobileLabels: {
    menu: string;
    description: string;
    open: string;
    close: string;
  };
};

const subscribeToPortalHost = () => () => {};

function subscribeToSettingsNavPosition(onChange: () => void) {
  if (typeof window === "undefined") {
    return () => {};
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key === SETTINGS_NAV_POSITION_STORAGE_KEY || event.key === null) {
      onChange();
    }
  };
  const handlePreferenceChange = () => onChange();

  window.addEventListener("storage", handleStorage);
  window.addEventListener(SETTINGS_NAV_POSITION_CHANGE_EVENT, handlePreferenceChange);

  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(SETTINGS_NAV_POSITION_CHANGE_EVENT, handlePreferenceChange);
  };
}

function getSettingsNavPositionSnapshot() {
  if (typeof window === "undefined") {
    return DEFAULT_SETTINGS_NAV_POSITION;
  }

  try {
    return readSettingsNavPosition(window.localStorage);
  } catch {
    return DEFAULT_SETTINGS_NAV_POSITION;
  }
}

function getServerSettingsNavPositionSnapshot() {
  return DEFAULT_SETTINGS_NAV_POSITION;
}

export function SettingsNav({ locale, farmId, labels, mobileLabels }: SettingsNavProps) {
  const pathname = usePathname();
  const drawerId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const portalHost = useSyncExternalStore<HTMLElement | null>(
    subscribeToPortalHost,
    () => document.body,
    () => null,
  );
  const navPosition = useSyncExternalStore(
    subscribeToSettingsNavPosition,
    getSettingsNavPositionSnapshot,
    getServerSettingsNavPositionSnapshot,
  );
  const reduceMotion = useReducedMotion();
  const isRightPosition = navPosition === "right";
  const drawerOffset = isRightPosition ? 18 : -18;
  const drawerExitOffset = isRightPosition ? 12 : -12;
  const farmQuery = farmId ? `?farm=${encodeURIComponent(farmId)}` : "";

  const tabs = [
    [labels.workspace, "/dashboard/settings/workspace", Building2],
    [labels.preferences, "/dashboard/settings/preferences", Globe],
    [labels.developer, "/dashboard/settings/developer", Terminal],
    [labels.trash, "/dashboard/settings/trash", Trash2],
  ].map(([name, path, icon]) => ({
    name: name as string,
    href: `${localizePath(locale, path as string)}${farmQuery}`,
    match: localizePath(locale, path as string),
    icon: icon as typeof Building2,
  }));

  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    const trigger = triggerRef.current;
    document.body.style.overflow = "hidden";
    const focusFrame = window.requestAnimationFrame(() => {
      const drawer = document.getElementById(drawerId);
      const preferredLink = drawer?.querySelector<HTMLElement>('[aria-current="page"]')
        ?? drawer?.querySelector<HTMLElement>('a[href]');
      preferredLink?.focus();
    });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
        return;
      }

      if (event.key !== "Tab") return;
      const drawer = document.getElementById(drawerId);
      const focusable = drawer?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
      trigger?.focus();
    };
  }, [drawerId, isOpen]);

  const links = tabs.map((tab) => {
    const isActive = pathname === tab.match || pathname.startsWith(`${tab.match}/`);
    return (
      <Link
        key={tab.name}
        href={tab.href}
        prefetch
        onClick={() => setIsOpen(false)}
        aria-current={isActive ? "page" : undefined}
        className={`gandeo-touch-target group flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring ${
          isActive
            ? "bg-primary text-primary-foreground"
            : "text-muted-foreground hover:bg-muted hover:text-foreground"
        }`}
      >
        <tab.icon className={`h-4 w-4 ${isActive ? "text-primary-foreground" : "text-muted-foreground group-hover:text-foreground"}`} />
        {tab.name}
      </Link>
    );
  });

  const mobileLinks = tabs.map((tab, index) => {
    const isActive = pathname === tab.match || pathname.startsWith(`${tab.match}/`);

    return (
      <motion.div
        key={tab.href}
        initial={reduceMotion ? { opacity: 0 } : { opacity: 0, x: isRightPosition ? 10 : -10 }}
        animate={{ opacity: 1, x: 0 }}
        transition={reduceMotion
          ? { duration: 0.08 }
          : { duration: 0.22, delay: 0.04 + index * 0.035, ease: [0.22, 1, 0.36, 1] }}
      >
        <Link
          href={tab.href}
          prefetch
          onClick={() => setIsOpen(false)}
          aria-current={isActive ? "page" : undefined}
          className={`group flex h-12 items-center gap-3 rounded-[0.95rem] px-3 text-sm font-semibold transition-[background-color,color,transform] duration-200 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-1 focus:ring-offset-card active:scale-[0.98] ${
            isActive
              ? "bg-primary text-primary-foreground shadow-md shadow-primary/20"
              : "text-foreground hover:bg-muted"
          }`}
        >
          <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-colors ${
            isActive
              ? "bg-primary-foreground/15 text-primary-foreground"
              : "bg-primary/10 text-primary group-hover:bg-primary/15"
          }`}>
            <tab.icon className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="min-w-0 truncate">{tab.name}</span>
        </Link>
      </motion.div>
    );
  });

  const mobileNavigation = portalHost ? createPortal(
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={isOpen ? mobileLabels.close : mobileLabels.open}
        aria-expanded={isOpen}
        aria-controls={drawerId}
        onClick={() => setIsOpen((open) => !open)}
        className={`fixed ${isRightPosition ? "right-0 rounded-l-2xl border-r-0" : "left-0 rounded-r-2xl border-l-0"} top-1/2 z-[130] flex min-h-11 min-w-11 -translate-y-1/2 items-center justify-center border backdrop-blur-xl transition-[background-color,border-color,box-shadow] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 md:hidden ${
          isOpen
            ? "border-primary/30 bg-primary text-primary-foreground shadow-[0_10px_30px_rgb(0,0,0,0.22)]"
            : "border-border bg-card/95 text-primary shadow-[0_8px_24px_rgb(0,0,0,0.16)] hover:bg-muted"
        }`}
      >
        {isRightPosition ? (
          <ChevronLeft
            className={`h-5 w-5 transition-transform duration-300 ${isOpen ? "rotate-180" : "rotate-0"}`}
            aria-hidden="true"
          />
        ) : (
          <ChevronRight
            className={`h-5 w-5 transition-transform duration-300 ${isOpen ? "rotate-180" : "rotate-0"}`}
            aria-hidden="true"
          />
        )}
      </button>

      <AnimatePresence>
        {isOpen ? (
          <>
            <motion.button
              type="button"
              aria-label={mobileLabels.close}
              className="fixed inset-0 z-[110] bg-background/25 backdrop-blur-[2px] md:hidden"
              onClick={() => setIsOpen(false)}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduceMotion ? 0.08 : 0.2 }}
            />
            <motion.nav
              id={drawerId}
              role="dialog"
              aria-modal="true"
              aria-label={mobileLabels.menu}
              className={`fixed ${isRightPosition ? "right-14" : "left-14"} top-1/2 z-[120] grid max-h-[calc(100dvh-2rem)] w-[min(19rem,calc(100vw-4.5rem))] grid-cols-1 gap-1 overflow-y-auto rounded-[1.4rem] border border-border/80 bg-card/95 p-2 shadow-2xl shadow-foreground/15 backdrop-blur-xl md:hidden`}
              style={{ transformOrigin: isRightPosition ? "right center" : "left center" }}
              initial={reduceMotion
                ? { opacity: 0, y: "-50%" }
                : { opacity: 0, x: drawerOffset, y: "-50%", scale: 0.92 }}
              animate={{ opacity: 1, x: 0, y: "-50%", scale: 1 }}
              exit={reduceMotion
                ? { opacity: 0, y: "-50%" }
                : { opacity: 0, x: drawerExitOffset, y: "-50%", scale: 0.95 }}
              transition={reduceMotion
                ? { duration: 0.08 }
                : { type: "spring", stiffness: 420, damping: 32, mass: 0.8 }}
            >
              {mobileLinks}
            </motion.nav>
          </>
        ) : null}
      </AnimatePresence>
    </>,
    portalHost,
  ) : null;

  return (
    <>
      {mobileNavigation}

      <nav className="gandeo-surface hidden flex-col space-y-1 rounded-2xl border border-border bg-background/90 p-2 shadow-sm backdrop-blur md:flex">
        {links}
      </nav>
    </>
  );
}
