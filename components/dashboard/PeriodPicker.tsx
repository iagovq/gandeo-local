'use client';

import { useEffect, useId, useRef, useState, type MutableRefObject } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown } from 'lucide-react';

type PeriodPickerLabels = {
  periodSelector: string;
  monthSelector: string;
  yearSelector: string;
  done: string;
};

type PeriodPickerProps = {
  month: number;
  year: number;
  monthOptions: string[];
  yearOptions: number[];
  labels: PeriodPickerLabels;
  onChange: (month: number, year: number) => void;
  onDraftChange?: (month: number, year: number) => void;
  className?: string;
};

type PeriodValue = {
  month: number;
  year: number;
};

function centerPeriodOption(option: HTMLElement, behavior: ScrollBehavior = 'auto') {
  const container = option.closest<HTMLDivElement>('[data-period-wheel]');
  if (!container) return;

  const targetTop = option.offsetTop - (container.clientHeight - option.offsetHeight) / 2;
  container.scrollTo({ top: Math.max(0, targetTop), behavior });
}

export function PeriodPicker({
  month,
  year,
  monthOptions,
  yearOptions,
  labels,
  onChange,
  onDraftChange,
  className = '',
}: PeriodPickerProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<PeriodValue>({ month, year });
  const popoverId = useId();
  const monthRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const yearRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (!open) return;

    const frame = window.requestAnimationFrame(() => {
      const monthOption = monthRefs.current[month - 1];
      if (monthOption) {
        centerPeriodOption(monthOption);
      }

      const yearIndex = yearOptions.findIndex((option) => option === year);
      if (yearIndex >= 0) {
        const yearOption = yearRefs.current[yearIndex];
        if (yearOption) {
          centerPeriodOption(yearOption);
        }
      }
    });

    function closeWithEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }

    document.addEventListener('keydown', closeWithEscape);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener('keydown', closeWithEscape);
    };
  }, [month, open, year, yearOptions]);

  function selectPeriod() {
    onChange(draft.month, draft.year);
    setOpen(false);
  }

  function updateDraft(
    getNextValue: (current: PeriodValue) => PeriodValue,
    notifyPreview = false,
  ) {
    const nextValue = getNextValue(draft);
    if (nextValue.month === draft.month && nextValue.year === draft.year) return;

    setDraft(nextValue);
    if (notifyPreview) {
      onDraftChange?.(nextValue.month, nextValue.year);
    }
  }

  function togglePicker() {
    if (!open) {
      setDraft({ month, year });
    }
    setOpen((current) => !current);
  }

  const displayMonth = open ? draft.month : month;
  const displayYear = open ? draft.year : year;
  const selectedMonthLabel = monthOptions[displayMonth - 1] ?? monthOptions[0] ?? '';

  return (
    <div className="relative min-w-0">
      <button
        type="button"
        data-period-picker
        aria-label={`${labels.periodSelector}: ${selectedMonthLabel} ${displayYear}`}
        aria-controls={popoverId}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={togglePicker}
        className={`inline-flex h-10 w-full max-w-full min-w-0 items-center justify-between gap-1.5 rounded-full border border-border/70 bg-surface-control px-2.5 text-[13px] font-semibold text-foreground shadow-sm transition-[border-color,box-shadow,transform] hover:border-primary/60 focus:outline-none focus:ring-2 focus:ring-primary/30 active:scale-[0.98] sm:w-auto sm:min-w-[9.75rem] sm:gap-2 sm:px-3.5 sm:text-sm ${className}`}
      >
        <span className="min-w-0 flex-1 truncate">{selectedMonthLabel} {displayYear}</span>
        <ChevronDown
          aria-hidden="true"
          className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && typeof document !== 'undefined'
        ? createPortal(
            <>
              <div
                aria-hidden="true"
                className="fixed inset-0 z-[220] bg-black/20 backdrop-blur-[2px]"
                onClick={() => setOpen(false)}
              />
              <div
                id={popoverId}
                role="dialog"
                aria-modal="true"
                aria-label={labels.periodSelector}
                className="fixed left-1/2 top-1/2 z-[230] max-h-[calc(100dvh-2rem)] w-[min(24rem,calc(100vw-1rem))] -translate-x-1/2 -translate-y-1/2 origin-center overflow-hidden rounded-[1.75rem] border border-border/80 bg-card/95 text-foreground shadow-2xl shadow-black/25 backdrop-blur-xl animate-in fade-in zoom-in-95 duration-200"
              >
                <div className="flex items-center justify-between gap-4 border-b border-border/60 px-5 pb-3.5 pt-4">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
                      {labels.periodSelector}
                    </p>
                    <p className="mt-1 text-lg font-bold tracking-tight text-foreground">
                      {selectedMonthLabel} {displayYear}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={selectPeriod}
                    aria-label={labels.done}
                    className="gandeo-touch-target rounded-full px-3 text-sm font-bold text-primary transition-colors hover:bg-primary/10 focus:outline-none focus:ring-2 focus:ring-primary/35"
                  >
                    {labels.done}
                  </button>
                </div>

                <div className="grid grid-cols-2 divide-x divide-border/60 px-3 pb-4 pt-3">
                  <PeriodColumn
                    label={labels.monthSelector}
                    options={monthOptions}
                    selectedIndex={draft.month - 1}
                    optionRefs={monthRefs}
                    onSelect={(index, source) => updateDraft(
                      (current) => ({ ...current, month: index + 1 }),
                      source === 'click',
                    )}
                  />
                  <PeriodColumn
                    label={labels.yearSelector}
                    options={yearOptions.map(String)}
                    selectedIndex={yearOptions.findIndex((option) => option === draft.year)}
                    optionRefs={yearRefs}
                    onSelect={(index, source) => updateDraft(
                      (current) => ({ ...current, year: yearOptions[index] ?? current.year }),
                      source === 'click',
                    )}
                  />
                </div>
              </div>
            </>,
            document.body,
          )
        : null}
    </div>
  );
}

function PeriodColumn({
  label,
  options,
  selectedIndex,
  optionRefs,
  onSelect,
}: {
  label: string;
  options: string[];
  selectedIndex: number;
  optionRefs: MutableRefObject<Array<HTMLButtonElement | null>>;
  onSelect: (index: number, source: 'scroll' | 'click') => void;
}) {
  const wheelRef = useRef<HTMLDivElement | null>(null);
  const scrollFrame = useRef<number | null>(null);

  function getCenteredIndex(container: HTMLDivElement) {
    const center = container.getBoundingClientRect().top + container.clientHeight / 2;
    const options = Array.from(container.querySelectorAll<HTMLElement>('[role="option"]'));

    return options.reduce(
      (closestIndex, option, index) => {
        const closest = options[closestIndex];
        if (!closest) return index;

        const distance = Math.abs(option.getBoundingClientRect().top + option.offsetHeight / 2 - center);
        const closestDistance = Math.abs(closest.getBoundingClientRect().top + closest.offsetHeight / 2 - center);
        return distance < closestDistance ? index : closestIndex;
      },
      -1,
    );
  }

  function handleScroll(event: React.UIEvent<HTMLDivElement>) {
    const container = event.currentTarget;
    if (scrollFrame.current !== null) {
      window.cancelAnimationFrame(scrollFrame.current);
    }

    scrollFrame.current = window.requestAnimationFrame(() => {
      const centeredIndex = getCenteredIndex(container);
      if (centeredIndex >= 0 && centeredIndex !== selectedIndex) {
        onSelect(centeredIndex, 'scroll');
      }
    });
  }

  function chooseOption(index: number) {
    onSelect(index, 'click');
    window.requestAnimationFrame(() => {
      const option = optionRefs.current[index];
      if (option) {
        centerPeriodOption(option, 'smooth');
      }
    });
  }

  useEffect(() => {
    return () => {
      if (scrollFrame.current !== null) {
        window.cancelAnimationFrame(scrollFrame.current);
      }
    };
  }, []);

  return (
    <div className="min-w-0 px-1.5 first:pl-0 last:pr-0">
      <p className="mb-1.5 text-center text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
        {label}
      </p>
      <div
        ref={wheelRef}
        role="listbox"
        aria-label={label}
        data-period-wheel
        onScroll={handleScroll}
        className="relative h-52 overflow-y-auto overscroll-contain rounded-2xl scroll-smooth snap-y snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-1/2 z-20 h-10 -translate-y-1/2 rounded-xl border-y border-primary/30 bg-primary/10 shadow-[0_0_24px] shadow-primary/5" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-20 h-20 bg-gradient-to-b from-card via-card/80 to-transparent" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-20 bg-gradient-to-t from-card via-card/80 to-transparent" />
        <div className="relative z-10 py-[5.25rem]">
          {options.map((option, index) => {
            const selected = index === selectedIndex;

            return (
              <button
                key={`${option}-${index}`}
                type="button"
                role="option"
                aria-selected={selected}
                tabIndex={selected ? 0 : -1}
                ref={(element) => {
                  optionRefs.current[index] = element;
                }}
                onClick={() => chooseOption(index)}
                onKeyDown={(event) => {
                  if (event.key === 'ArrowDown') {
                    event.preventDefault();
                    chooseOption(Math.min(index + 1, options.length - 1));
                  }
                  if (event.key === 'ArrowUp') {
                    event.preventDefault();
                    chooseOption(Math.max(index - 1, 0));
                  }
                }}
                className={`flex h-10 w-full touch-manipulation snap-center items-center justify-center rounded-xl px-2 text-center text-sm transition-[color,transform,opacity] duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${selected ? 'scale-[1.03] font-bold text-primary' : 'text-muted-foreground/80 hover:text-foreground'}`}
              >
                <span className="truncate">{option}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
