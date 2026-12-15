'use client';

import { Beef, Milk } from 'lucide-react';
import { useState } from 'react';

import type { FarmType } from '@/lib/domain/farms/farm.types';
import type { Messages } from '@/lib/i18n/request';

type ProductionProfileLabels = Messages['dashboard']['productionProfile'];

export function FarmProductionTypePicker({
  labels,
  defaultType = 'beef_cattle',
  defaultProcessingEnabled = false,
}: {
  labels: ProductionProfileLabels;
  defaultType?: FarmType;
  defaultProcessingEnabled?: boolean;
}) {
  const [selectedType, setSelectedType] = useState<FarmType>(defaultType);

  return (
    <fieldset className="min-w-0">
      <legend className="text-sm font-semibold text-foreground">{labels.legend}</legend>
      <p className="mt-1 text-sm leading-6 text-muted-foreground">{labels.description}</p>

      <div className="mt-3 grid min-w-0 gap-3 sm:grid-cols-2">
        {([
          { value: 'beef_cattle' as const, copy: labels.beef, Icon: Beef },
          { value: 'dairy_cattle' as const, copy: labels.dairy, Icon: Milk },
        ]).map(({ value, copy, Icon }) => {
          const selected = selectedType === value;
          return (
            <label
              key={value}
              className={`flex min-h-[44px] min-w-0 cursor-pointer gap-3 rounded-2xl border p-4 transition focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 focus-within:ring-offset-card ${
                selected
                  ? 'border-primary bg-primary/8 shadow-sm'
                  : 'border-border bg-background hover:border-primary/35'
              }`}
            >
              <input
                type="radio"
                name="farmType"
                value={value}
                checked={selected}
                onChange={() => setSelectedType(value)}
                className="mt-1 h-4 w-4 shrink-0 accent-primary"
              />
              <span className="min-w-0">
                <span className="flex items-center gap-2 font-bold text-foreground">
                  <Icon className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                  <span>{copy.title}</span>
                </span>
                <span className="mt-1 block text-sm leading-5 text-muted-foreground">
                  {copy.description}
                </span>
              </span>
            </label>
          );
        })}
      </div>

      {selectedType === 'dairy_cattle' ? (
        <label className="mt-3 flex min-h-[44px] min-w-0 cursor-pointer items-start gap-3 rounded-2xl border border-border bg-muted/25 p-4 focus-within:ring-2 focus-within:ring-ring">
          <input
            type="checkbox"
            name="dairyProcessingEnabled"
            defaultChecked={defaultType === 'dairy_cattle' && defaultProcessingEnabled}
            className="mt-1 h-4 w-4 shrink-0 accent-primary"
          />
          <span className="min-w-0">
            <span className="block font-bold text-foreground">{labels.processing.title}</span>
            <span className="mt-1 block text-sm leading-5 text-muted-foreground">
              {labels.processing.description}
            </span>
          </span>
        </label>
      ) : null}
    </fieldset>
  );
}
