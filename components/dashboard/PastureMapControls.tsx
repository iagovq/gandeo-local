'use client';

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, ChevronDown, Eye, EyeOff, Layers3, LocateFixed, Maximize2, Minimize2, Plus } from 'lucide-react';
import { useState } from 'react';

import { SearchableSelect } from '@/components/ui/SearchableSelect';
import type { MapLayer } from '@/lib/domain/pastures/pasture-map';

type PastureMapControlsProps = {
  onFit: () => void;
  onFullscreenToggle?: () => void;
  isFullscreen?: boolean;
  viewMode?: 'general' | 'occupation' | 'rest';
  onViewModeChange?: (mode: 'general' | 'occupation' | 'rest') => void;
  labels: {
    mapControls: string;
    mapFit: string;
    mapShowZones: string;
    mapHideZones: string;
    mapView: string;
    mapViewGeneral: string;
    mapViewOccupation: string;
    mapViewRest: string;
    mapLayer: string;
    mapLayerStandard: string;
    mapLayerSatellite: string;
    mapLayerRelief: string;
    mapAddPasture: string;
    mapFullscreen: string;
    mapExitFullscreen: string;
  };
  showZones?: boolean;
  onToggleZones?: () => void;
  onAddPasture?: () => void;
  mapLayer?: MapLayer;
  onMapLayerChange?: (layer: MapLayer) => void;
};

export function PastureMapControls({ onFit, onFullscreenToggle, isFullscreen = false, viewMode = 'general', onViewModeChange, labels, showZones = true, onToggleZones, onAddPasture, mapLayer = 'satellite', onMapLayerChange }: PastureMapControlsProps) {
  const [layerMenuOpen, setLayerMenuOpen] = useState(false);
  const reduceMotion = useReducedMotion();

  return (
    <div className="absolute left-4 right-4 top-4 z-10 flex flex-wrap items-start justify-between gap-2" aria-label={labels.mapControls}>
      <div className="flex max-w-full flex-wrap items-center gap-1 rounded-2xl border border-white/20 bg-[#102017]/90 p-1 text-white shadow-xl backdrop-blur">
        {onAddPasture ? <button type="button" onClick={onAddPasture} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-primary px-3 text-xs font-bold text-primary-foreground transition hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"><Plus className="h-3.5 w-3.5" aria-hidden="true" />{labels.mapAddPasture}</button> : null}
        <button type="button" onClick={onFit} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-white/10 px-3 text-xs font-bold text-white transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          <LocateFixed className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          {labels.mapFit}
        </button>
        {onFullscreenToggle ? <button type="button" aria-pressed={isFullscreen} onClick={onFullscreenToggle} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-white/10 px-3 text-xs font-bold text-white transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          {isFullscreen ? <Minimize2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" /> : <Maximize2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />}
          {isFullscreen ? labels.mapExitFullscreen : labels.mapFullscreen}
        </button> : null}
        {onViewModeChange ? <label className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/10 px-3 text-xs font-bold text-white">
          <span className="sr-only">{labels.mapView}</span>
          <SearchableSelect aria-label={labels.mapView} value={viewMode} onValueChange={(value) => onViewModeChange(value as 'general' | 'occupation' | 'rest')} className="max-w-[9.5rem] border-0 bg-transparent text-xs font-bold text-white outline-none [&>option]:text-foreground">
            <option value="general">{labels.mapViewGeneral}</option>
            <option value="occupation">{labels.mapViewOccupation}</option>
            <option value="rest">{labels.mapViewRest}</option>
          </SearchableSelect>
        </label> : null}
        {onToggleZones ? <button type="button" aria-pressed={showZones} onClick={onToggleZones} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-white/10 px-3 text-xs font-bold text-white transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          {showZones ? <EyeOff className="h-3.5 w-3.5 text-primary" aria-hidden="true" /> : <Eye className="h-3.5 w-3.5 text-primary" aria-hidden="true" />}
          {showZones ? labels.mapHideZones : labels.mapShowZones}
        </button> : null}
        {onMapLayerChange ? <div className="relative">
          <button type="button" aria-haspopup="menu" aria-expanded={layerMenuOpen} onClick={() => setLayerMenuOpen((value) => !value)} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-white/10 px-3 text-xs font-bold text-white transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
            <Layers3 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            {labels.mapLayer}
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${layerMenuOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>
          <AnimatePresence initial={false}>
            {layerMenuOpen ? <motion.div role="menu" aria-label={labels.mapLayer} initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.97 }} transition={reduceMotion ? { duration: 0 } : { duration: 0.18, ease: 'easeOut' }} className="absolute right-0 top-full z-30 mt-2 grid min-w-44 gap-1 rounded-2xl border border-white/20 bg-[#102017]/98 p-1.5 text-white shadow-2xl backdrop-blur-xl">
              <LayerOption value="standard" selected={mapLayer === 'standard'} label={labels.mapLayerStandard} onSelect={() => { onMapLayerChange('standard'); setLayerMenuOpen(false); }} />
              <LayerOption value="satellite" selected={mapLayer === 'satellite'} label={labels.mapLayerSatellite} onSelect={() => { onMapLayerChange('satellite'); setLayerMenuOpen(false); }} />
              <LayerOption value="relief" selected={mapLayer === 'relief'} label={labels.mapLayerRelief} onSelect={() => { onMapLayerChange('relief'); setLayerMenuOpen(false); }} />
            </motion.div> : null}
          </AnimatePresence>
        </div> : null}
      </div>
    </div>
  );
}

function LayerOption({ value, selected, label, onSelect }: { value: MapLayer; selected: boolean; label: string; onSelect: () => void }) {
  return <button type="button" role="menuitemradio" aria-checked={selected} data-map-layer={value} onClick={onSelect} className={`flex min-h-10 items-center justify-between gap-3 rounded-xl px-3 text-left text-xs font-bold transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring ${selected ? 'bg-primary/20 text-primary' : 'text-white'}`}>
    <span>{label}</span>
    {selected ? <Check className="h-4 w-4" aria-hidden="true" /> : null}
  </button>;
}
