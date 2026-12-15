'use client';

import { createPortal } from 'react-dom';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import {
  BookOpenText,
  CircleDollarSign,
  FileArchive,
  MapPinned,
  ReceiptText,
  TrendingUp,
  Wheat,
} from 'lucide-react';

const shortcutIcons = {
  notebook: BookOpenText,
  map: MapPinned,
  dollar: CircleDollarSign,
  receipt: ReceiptText,
  chart: TrendingUp,
  wheat: Wheat,
  archive: FileArchive,
} as const;

type ShortcutItem = {
  key: string;
  label: string;
  href: string;
  icon: keyof typeof shortcutIcons;
};

type DashboardShortcutMenuProps = {
  menuId: string;
  tourTarget: string;
  href: string;
  label: string;
  isActive: boolean;
  items: readonly ShortcutItem[];
  trigger: ReactNode;
};

type MenuPlacement = 'anchored' | 'centered';

export function DashboardShortcutMenu({
  menuId,
  tourTarget,
  href,
  label,
  isActive,
  items,
  trigger,
}: DashboardShortcutMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [menuPlacement, setMenuPlacement] = useState<MenuPlacement>('anchored');
  const wrapperRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLAnchorElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const hoverTimerRef = useRef<number | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const didLongPressRef = useRef(false);
  const focusFirstItemRef = useRef(false);

  const clearTimer = (timerRef: { current: number | null }) => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const closeMenu = () => {
    clearTimer(hoverTimerRef);
    clearTimer(longPressTimerRef);
    clearTimer(closeTimerRef);
    setIsOpen(false);
  };

  const openMenu = (focusFirstItem = false, placement: MenuPlacement = 'anchored') => {
    clearTimer(hoverTimerRef);
    clearTimer(longPressTimerRef);
    clearTimer(closeTimerRef);
    focusFirstItemRef.current = focusFirstItem;
    setMenuPlacement(placement);
    setIsOpen(true);
  };

  const scheduleClose = () => {
    clearTimer(closeTimerRef);
    closeTimerRef.current = window.setTimeout(() => setIsOpen(false), 450);
  };

  useEffect(() => () => {
    clearTimer(hoverTimerRef);
    clearTimer(longPressTimerRef);
    clearTimer(closeTimerRef);
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const handleOutsidePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (wrapperRef.current?.contains(target) || menuRef.current?.contains(target)) return;

      clearTimer(hoverTimerRef);
      clearTimer(longPressTimerRef);
      clearTimer(closeTimerRef);
      setIsOpen(false);
    };

    document.addEventListener('pointerdown', handleOutsidePointerDown);
    return () => document.removeEventListener('pointerdown', handleOutsidePointerDown);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !focusFirstItemRef.current) return;
    focusFirstItemRef.current = false;
    window.requestAnimationFrame(() => {
      menuRef.current?.querySelector<HTMLAnchorElement>('[role="menuitem"]')?.focus();
    });
  }, [isOpen]);

  const scheduleDesktopOpen = (pointerType: string) => {
    if (pointerType !== 'mouse') return;
    clearTimer(hoverTimerRef);
    hoverTimerRef.current = window.setTimeout(() => openMenu(), 500);
  };

  const startLongPress = (pointerType: string) => {
    if (pointerType === 'mouse') return;
    clearTimer(longPressTimerRef);
    didLongPressRef.current = false;
    longPressTimerRef.current = window.setTimeout(() => {
      didLongPressRef.current = true;
      openMenu(false, 'centered');
      if ('vibrate' in navigator) navigator.vibrate?.(10);
    }, 500);
  };

  const menu = isOpen ? (
    <div
      ref={menuRef}
      id={menuId}
      role="menu"
      aria-label={label}
      data-menu-placement={menuPlacement}
      onContextMenu={(event) => event.preventDefault()}
      className={`gandeo-dashboard-shortcut-menu w-[min(19rem,calc(100vw-1.5rem))] rounded-[1.35rem] border border-border/80 bg-card/95 p-2.5 text-foreground shadow-[0_18px_50px_rgb(0,0,0,0.28)] backdrop-blur-2xl ${
        menuPlacement === 'centered'
          ? 'gandeo-dashboard-shortcut-menu--centered'
          : 'absolute bottom-full right-0 z-[70] mb-3'
      }`}
    >
      <div className="grid gap-1.5">
        {items.map(({ key, label: itemLabel, href: itemHref, icon }) => {
          const Icon = shortcutIcons[icon];
          return (
            <Link
              key={key}
              href={itemHref}
              prefetch={true}
              role="menuitem"
              className="gandeo-dashboard-shortcut-item group/item flex min-h-12 items-center gap-3 rounded-xl border border-transparent px-3 py-2 text-left transition-colors hover:border-primary/40 hover:bg-primary/10 focus-visible:border-primary/60 focus-visible:bg-primary/10"
              onClick={closeMenu}
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary transition-transform duration-200 group-hover/item:scale-105">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">{itemLabel}</span>
              <span aria-hidden="true" className="text-lg leading-none text-muted-foreground transition-transform duration-200 group-hover/item:translate-x-0.5">›</span>
            </Link>
          );
        })}
      </div>
    </div>
  ) : null;

  return (
    <div
      ref={wrapperRef}
      className="gandeo-dashboard-shortcut-trigger relative flex h-12 min-w-0 items-center"
      onPointerEnter={(event) => {
        clearTimer(closeTimerRef);
        scheduleDesktopOpen(event.pointerType);
      }}
      onPointerLeave={(event) => {
        clearTimer(hoverTimerRef);
        clearTimer(longPressTimerRef);
        if (event.pointerType === 'mouse' && isOpen && menuPlacement === 'anchored') scheduleClose();
      }}
      onContextMenu={(event) => event.preventDefault()}
    >
      <Link
        ref={triggerRef}
        data-dashboard-tour-target={tourTarget}
        data-nav-active={isActive ? 'true' : 'false'}
        href={href}
        prefetch={true}
        aria-label={label}
        aria-current={isActive ? 'page' : undefined}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={menuId}
        onPointerDown={(event) => startLongPress(event.pointerType)}
        onPointerUp={() => clearTimer(longPressTimerRef)}
        onPointerCancel={() => {
          clearTimer(longPressTimerRef);
          didLongPressRef.current = false;
        }}
        onClick={(event) => {
          if (!didLongPressRef.current) return;
          event.preventDefault();
          event.stopPropagation();
          didLongPressRef.current = false;
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && isOpen) {
            event.preventDefault();
            closeMenu();
            triggerRef.current?.focus();
          } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            openMenu(true);
          }
        }}
        className={`gandeo-motion-nav-item group relative flex h-12 w-full min-w-0 items-center justify-center whitespace-nowrap rounded-full transition-colors active:scale-95 motion-reduce:transform-none motion-reduce:transition-none ${
          isActive ? 'text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
        }`}
      >
        {trigger}
      </Link>

      {menuPlacement === 'centered' && menu && typeof document !== 'undefined'
        ? createPortal(menu, document.body)
        : menu}
    </div>
  );
}
