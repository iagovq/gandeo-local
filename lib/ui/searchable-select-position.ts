export type SearchableSelectMenuPlacement = 'auto' | 'bottom' | 'top';

export type SearchableSelectMenuPosition = {
  /** One of top/bottom is set so a top menu stays flush even when its content is shorter than maxHeight. */
  top: number | null;
  bottom: number | null;
  left: number;
  width: number;
  maxHeight: number;
  placement: 'bottom' | 'top';
};

type SearchableSelectAnchor = {
  top: number;
  bottom: number;
  left: number;
  width: number;
};

type SearchableSelectViewport = {
  width: number;
  height: number;
};

type SearchableSelectMenuPositionOptions = {
  anchor: SearchableSelectAnchor;
  viewport: SearchableSelectViewport;
  menuPlacement?: SearchableSelectMenuPlacement;
};

const VIEWPORT_PADDING = 8;
const PREFERRED_MAX_HEIGHT = 240;
const MINIMUM_COMFORTABLE_HEIGHT = 160;

/**
 * Resolves a portalled menu position without introducing a visual gap from
 * its trigger. The viewport values are passed in so the placement policy can
 * be tested without a browser and reused consistently by every selector.
 */
export function resolveSearchableSelectMenuPosition({
  anchor,
  viewport,
  menuPlacement = 'auto',
}: SearchableSelectMenuPositionOptions): SearchableSelectMenuPosition {
  const spaceAbove = Math.max(0, anchor.top - VIEWPORT_PADDING);
  const spaceBelow = Math.max(0, viewport.height - anchor.bottom - VIEWPORT_PADDING);
  const canFitComfortablyBelow = spaceBelow >= MINIMUM_COMFORTABLE_HEIGHT;
  const canFitComfortablyAbove = spaceAbove >= MINIMUM_COMFORTABLE_HEIGHT;
  const shouldPlaceTop = menuPlacement === 'top'
    || menuPlacement !== 'bottom'
      && !canFitComfortablyBelow
      && (canFitComfortablyAbove || spaceAbove > spaceBelow);
  const availableSpace = shouldPlaceTop ? spaceAbove : spaceBelow;
  const maxHeight = Math.max(1, Math.min(PREFERRED_MAX_HEIGHT, availableSpace));
  const width = Math.min(
    Math.max(1, anchor.width),
    Math.max(1, viewport.width - VIEWPORT_PADDING * 2),
  );
  const left = Math.min(
    Math.max(anchor.left, VIEWPORT_PADDING),
    Math.max(VIEWPORT_PADDING, viewport.width - width - VIEWPORT_PADDING),
  );

  // The menu is deliberately flush with the trigger. It remains portalled so
  // it can escape clipped cards and dialogs while following the trigger on
  // scroll.
  return {
    // Do not position a top menu with `top = anchor.top - maxHeight`: when the
    // list has fewer options than maxHeight that leaves a visible gap above
    // the trigger. Anchoring with bottom keeps the actual rendered menu flush
    // with the trigger while preserving adaptive placement during scroll.
    top: shouldPlaceTop ? null : Math.min(anchor.bottom, viewport.height - VIEWPORT_PADDING - maxHeight),
    bottom: shouldPlaceTop ? viewport.height - anchor.top : null,
    left,
    width,
    maxHeight,
    placement: shouldPlaceTop ? 'top' : 'bottom',
  };
}
