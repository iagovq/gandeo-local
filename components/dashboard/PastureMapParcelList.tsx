'use client';

import { ChevronRight, MapPin } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useState } from 'react';

import type { PastureLabels } from '@/components/dashboard/PastureFormFields';
import type { Pasture } from '@/lib/domain/pastures/pasture.types';
import { pastureMapPosition } from '@/lib/domain/pastures/pasture-map';

type PastureMapParcelListProps = {
  pastures: readonly Pasture[];
  labels: PastureLabels;
  selectedPastureId: string | null;
  hoveredPastureId: string | null;
  onHover: (pastureId: string | null) => void;
  onSelect: (pastureId: string) => void;
};

function locationLabel(pasture: Pasture, labels: PastureLabels) {
  const location = [pasture.placeName, pasture.municipality, pasture.province].filter(Boolean).join(' · ');
  if (location) return location;
  const coordinates = pastureMapPosition(pasture);
  return coordinates ? `${coordinates.lat.toFixed(4)}, ${coordinates.lng.toFixed(4)}` : labels.location;
}

export function PastureMapParcelList({ pastures, labels, selectedPastureId, hoveredPastureId, onHover, onSelect }: PastureMapParcelListProps) {
  const [open, setOpen] = useState(false);
  const reduceMotion = useReducedMotion();
  const transition = reduceMotion ? { duration: 0 } : { duration: 0.24, ease: 'easeOut' as const };

  return (
    <aside data-pasture-map-parcel-list className="absolute left-4 top-[4.5rem] z-10 max-w-[calc(100%-2rem)] text-white">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="pasture-map-parcel-list-content"
        aria-label={open ? labels.mapParcelListClose : labels.mapParcelListOpen}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-white/20 bg-[#102017]/92 px-3 text-xs font-bold shadow-xl backdrop-blur transition hover:bg-[#193324] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <motion.span className="grid h-4 w-4 place-items-center text-primary" animate={{ rotate: open ? 180 : 0 }} transition={transition}>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </motion.span>
        {labels.mapParcelListTitle}
      </button>

      <AnimatePresence initial={false}>
        {open ? (
        <motion.div id="pasture-map-parcel-list-content" initial={{ opacity: 0, height: 0, y: -8 }} animate={{ opacity: 1, height: 'auto', y: 0 }} exit={{ opacity: 0, height: 0, y: -8 }} transition={transition} className="mt-2 w-[min(20rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-white/20 bg-[#102017]/95 shadow-2xl backdrop-blur-xl">
          <header className="border-b border-white/10 px-4 py-3">
            <p className="text-sm font-extrabold text-white">{labels.mapParcelListTitle}</p>
            <p className="mt-1 text-xs leading-5 text-white/60">{labels.mapParcelListDescription}</p>
          </header>
          {pastures.length > 0 ? (
            <div className="max-h-[min(30rem,calc(100dvh-12rem))] overflow-y-auto p-2" role="list">
              {pastures.map((pasture) => {
                const mapped = Boolean(pastureMapPosition(pasture));
                const selected = pasture.id === selectedPastureId;
                const highlighted = pasture.id === hoveredPastureId;
                return (
                  <div key={pasture.id} role="listitem">
                    <button
                      type="button"
                      disabled={!mapped}
                      aria-pressed={selected || highlighted}
                      onMouseEnter={() => onHover(pasture.id)}
                      onMouseLeave={() => onHover(null)}
                      onFocus={() => onHover(pasture.id)}
                      onBlur={() => onHover(null)}
                      onClick={() => onSelect(pasture.id)}
                      className={`flex min-h-14 w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-45 ${selected ? 'bg-primary text-primary-foreground' : highlighted ? 'bg-white/15' : 'text-white hover:bg-white/10'}`}
                    >
                      <MapPin className={`mt-0.5 h-4 w-4 shrink-0 ${selected ? 'text-primary-foreground' : 'text-primary'}`} aria-hidden="true" />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-bold">{pasture.name}</span>
                        <span className={`mt-0.5 block truncate text-xs ${selected ? 'text-primary-foreground/75' : 'text-white/60'}`}>{locationLabel(pasture, labels)}</span>
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          ) : <p className="px-4 py-5 text-xs text-white/65">{labels.mapParcelListEmpty}</p>}
        </motion.div>
        ) : null}
      </AnimatePresence>
    </aside>
  );
}
