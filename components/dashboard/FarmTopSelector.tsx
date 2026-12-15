'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState, useTransition } from 'react';
import { Building2, LoaderCircle } from 'lucide-react';
import { LiquidSurface } from '@/components/ui/liquid';
import { SearchableSelect } from '@/components/ui/SearchableSelect';

import type { CurrentUserFarm } from '@/lib/domain/farms/farm.types';

type FarmTopSelectorProps = {
  farms: CurrentUserFarm[];
  currentFarmId: string;
  label: string;
  variant?: 'mobile' | 'desktop';
  labels?: {
    open: string;
    close: string;
    active: string;
    list: string;
    switching: string;
  };
};

export function FarmTopSelector({
  farms,
  currentFarmId,
  label,
  variant = 'desktop',
  labels,
}: FarmTopSelectorProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentFarm = farms.find((farm) => farm.id === currentFarmId) ?? farms[0];
  const [isPending, startTransition] = useTransition();
  const [pendingFarmId, setPendingFarmId] = useState<string | null>(null);

  if (!currentFarm) {
    return null;
  }

  const orderedFarms = [currentFarm, ...farms.filter((farm) => farm.id !== currentFarm.id)];

  function handleChange(nextFarmId: string) {
    if (nextFarmId === currentFarmId || isPending) {
      return;
    }

    const params = new URLSearchParams(searchParams.toString());
    params.set('farm', nextFarmId);
    setPendingFarmId(nextFarmId);
    window.dispatchEvent(new CustomEvent('gandeo:farm-changed', { detail: { farmId: nextFarmId } }));
    startTransition(() => {
      router.push(`${pathname}?${params.toString()}`);
    });
  }

  const isSwitching = isPending && pendingFarmId !== null && pendingFarmId !== currentFarmId;

  if (variant === 'mobile') {
    if (farms.length <= 1) {
      return (
        <span className="block truncate px-2 py-2 text-sm font-semibold text-foreground">
          {currentFarm.name}
        </span>
      );
    }

    const mobileLabels = labels ?? {
      open: label,
      close: label,
      active: label,
      list: label,
      switching: label,
    };

    return (
      <div className="relative min-w-0 md:hidden" aria-busy={isSwitching || undefined}>
        <LiquidSurface className="rounded-xl" interactive>
          <SearchableSelect
            value={currentFarmId}
            onValueChange={handleChange}
            disabled={isSwitching}
            selectedFirst
            readOnly
            menuPlacement="auto"
            aria-label={mobileLabels.open}
            className="min-h-11 w-full min-w-0 rounded-xl border-0 bg-transparent px-2 text-left text-sm font-semibold text-foreground shadow-none outline-none focus:border-0 focus:ring-0 focus:outline-none disabled:cursor-wait disabled:opacity-70"
          >
            {orderedFarms.map((farm) => {
              const isActive = farm.id === currentFarmId;
              return (
                <option key={farm.id} value={farm.id} aria-current={isActive ? 'true' : undefined}>
                  {farm.name}
                </option>
              );
            })}
          </SearchableSelect>
        </LiquidSurface>
        {isSwitching ? <FarmSwitchStatus label={mobileLabels.switching} /> : null}
      </div>
    );
  }

  if (farms.length <= 1) {
    return null;
  }

  return (
    <LiquidSurface className="hidden rounded-xl md:inline-flex md:w-[clamp(16rem,28vw,26rem)]" interactive aria-busy={isSwitching || undefined}>
      <label className="flex w-full min-w-0 cursor-pointer items-center gap-2 px-3 py-2 text-sm font-semibold text-foreground">
        <Building2 className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        <span className="sr-only">{label}</span>
        <SearchableSelect
          value={currentFarmId}
          onValueChange={handleChange}
          disabled={isSwitching}
          selectedFirst
          readOnly
          wrapOptions
          preserveRoundedCorners
          aria-label={label}
          title={currentFarm.name}
          className="min-w-0 rounded-lg border-0 bg-transparent px-1.5 text-sm font-semibold leading-5 outline-none shadow-none focus:border-0 focus:ring-0 focus:outline-none disabled:cursor-wait disabled:opacity-70"
        >
          {orderedFarms.map((farm) => {
            const isActive = farm.id === currentFarmId;
            return (
              <option key={farm.id} value={farm.id} aria-current={isActive ? 'true' : undefined}>
                {farm.name}
              </option>
            );
          })}
        </SearchableSelect>
      </label>
      {isSwitching ? <FarmSwitchStatus label={labels?.switching ?? label} /> : null}
    </LiquidSurface>
  );
}

function FarmSwitchStatus({ label }: { label: string }) {
  return (
    <span
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="pointer-events-none absolute left-1/2 top-[calc(100%+0.5rem)] z-[80] inline-flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border border-primary/25 bg-card/95 px-3 py-1.5 text-xs font-semibold text-primary shadow-lg shadow-primary/10 backdrop-blur-xl"
    >
      <LoaderCircle className="h-3.5 w-3.5 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />
      {label}
    </span>
  );
}
