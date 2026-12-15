"use client";

import { useMemo, useState } from "react";

import type { ExtractedWeight } from "@/lib/ai/document-extraction.schema";
import type { Animal } from "@/lib/domain/animals/animal.types";
import type { WeightRecord } from "@/lib/domain/weight/weight.types";
import type { WeightImportValidationCode } from "@/lib/domain/weight/weight-import.rules";
import type { Locale } from "@/lib/i18n/config";
import type { Messages } from "@/lib/i18n/request";
import { SearchableSelect } from "@/components/ui/SearchableSelect";

type WeightImportLabels = Messages["dashboard"]["documentDetail"]["weightImport"];
type ReviewAnimal = Pick<Animal, "id" | "earTag" | "name">;
type ExistingWeight = Pick<WeightRecord, "id" | "animalId" | "weightDate" | "weightKg">;

type WeightImportReviewProps = {
  weights: ExtractedWeight[];
  animals: ReviewAnimal[];
  existingWeights: ExistingWeight[];
  labels: WeightImportLabels;
  locale: Locale;
  canEdit: boolean;
};

const nonBlockingErrors = new Set<WeightImportValidationCode>([
  "source_unknown",
  "notes_truncated",
]);

function hasBlockingError(weight: ExtractedWeight, hasAssignedAnimal = false) {
  return weight.validationErrors.some((error) =>
    !nonBlockingErrors.has(error)
    && !(error === "animal_required" && hasAssignedAnimal));
}

function isDuplicate(
  weight: ExtractedWeight,
  animalId: string,
  existingWeights: ExistingWeight[],
) {
  return Boolean(
    animalId
    && weight.weightDate
    && weight.weightKg !== null
    && existingWeights.some((existing) =>
      existing.animalId === animalId
      && existing.weightDate === weight.weightDate
      && existing.weightKg === weight.weightKg),
  );
}

function formatDate(value: string | null, locale: Locale) {
  if (!value) return "—";
  return new Intl.DateTimeFormat(locale === "gl" ? "gl-ES" : "es-ES").format(
    new Date(`${value}T00:00:00`),
  );
}

function formatWeight(value: number | null, locale: Locale, unit: string) {
  if (value === null) return "—";
  return `${new Intl.NumberFormat(locale === "gl" ? "gl-ES" : "es-ES", {
    maximumFractionDigits: 2,
  }).format(value)} ${unit}`;
}

export function WeightImportReview({
  weights,
  animals,
  existingWeights,
  labels,
  locale,
  canEdit,
}: WeightImportReviewProps) {
  const initialAnimalIds = useMemo(() => Object.fromEntries(
    weights.map((weight) => [
      weight.actionId,
      weight.animalResolution?.kind === "ear_tag_exact"
        ? weight.animalResolution.animalId ?? ""
        : "",
    ]),
  ), [weights]);
  const [animalIds, setAnimalIds] = useState<Record<string, string>>(initialAnimalIds);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set(
    weights
      .filter((weight) => {
        const animalId = initialAnimalIds[weight.actionId] ?? "";
        return Boolean(
          animalId
          && !hasBlockingError(weight, Boolean(animalId))
          && !isDuplicate(weight, animalId, existingWeights),
        );
      })
      .map((weight) => weight.actionId),
  ));

  const rows = weights.map((weight) => {
    const animalId = animalIds[weight.actionId] ?? "";
    const duplicate = isDuplicate(weight, animalId, existingWeights);
    const blocked = hasBlockingError(weight, Boolean(animalId)) || !animalId;
    return { weight, animalId, duplicate, blocked };
  });
  const validRows = rows.filter((row) => !row.blocked && !row.duplicate);
  const blockedCount = rows.filter((row) => row.blocked).length;
  const duplicateCount = rows.filter((row) => row.duplicate).length;

  function toggleRow(actionId: string, checked: boolean) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (checked) next.add(actionId);
      else next.delete(actionId);
      return next;
    });
  }

  function selectValid() {
    setSelectedIds(new Set(validRows.map((row) => row.weight.actionId)));
  }

  function assignAnimal(weight: ExtractedWeight, animalId: string) {
    setAnimalIds((current) => ({ ...current, [weight.actionId]: animalId }));
    const canSelect = Boolean(
      animalId
      && !hasBlockingError(weight, Boolean(animalId))
      && !isDuplicate(weight, animalId, existingWeights),
    );
    toggleRow(weight.actionId, canSelect);
  }

  function statusFor(row: (typeof rows)[number]) {
    if (row.duplicate) {
      return {
        label: labels.statusDuplicate,
        className: "border-warning/30 bg-warning-muted text-warning",
      };
    }
    if (row.blocked) {
      return {
        label: labels.statusBlocked,
        className: "border-danger/30 bg-danger-muted text-danger",
      };
    }
    return {
      label: labels.statusValid,
      className: "border-primary/25 bg-success-muted text-primary",
    };
  }

  function errorsFor(row: (typeof rows)[number]) {
    const errors = row.weight.validationErrors
      .filter((code) => !(code === "animal_required" && row.animalId))
      .map((code) => labels.errors[code]);
    if (!row.animalId && !row.weight.validationErrors.includes("animal_required")) {
      errors.push(labels.unmatched);
    }
    return errors;
  }

  return (
    <section className="min-w-0 space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h3 className="text-lg font-bold text-foreground">{labels.title}</h3>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">
            {labels.description}
          </p>
        </div>
        {canEdit ? (
          <button
            type="button"
            onClick={selectValid}
            className="inline-flex h-11 items-center justify-center rounded-full border border-primary/25 bg-card px-4 text-sm font-semibold text-primary transition-colors hover:bg-accent/15 focus:outline-none focus:ring-2 focus:ring-ring"
          >
            {labels.selectValid}
          </button>
        ) : null}
      </div>

      <div aria-live="polite" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          [labels.selected, selectedIds.size],
          [labels.valid, validRows.length],
          [labels.blocked, blockedCount],
          [labels.duplicates, duplicateCount],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-border bg-muted/60 px-3 py-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
            <p className="mt-1 text-lg font-bold text-foreground">{value}</p>
          </div>
        ))}
      </div>

      {!canEdit ? (
        <p className="rounded-xl border border-border bg-muted p-3 text-sm text-muted-foreground">
          {labels.viewerNotice}
        </p>
      ) : null}

      {rows.map(({ weight, animalId }) => (
        <div key={`decision-${weight.actionId}`}>
          <input
            type="hidden"
            name={`weightDecision:${weight.actionId}`}
            value={selectedIds.has(weight.actionId) ? "existing" : "discard"}
          />
          {selectedIds.has(weight.actionId) && animalId ? (
            <input type="hidden" name={`weightAnimal:${weight.actionId}`} value={animalId} />
          ) : null}
        </div>
      ))}

      <table className="hidden w-full table-fixed border-separate border-spacing-0 md:table">
        <thead className="gandeo-table-sticky-head gandeo-table-sticky-head--modal bg-card">
          <tr className="text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            <th className="w-14 border-b border-border px-1 py-3"><span className="sr-only">{labels.selection}</span></th>
            <th className="w-16 border-b border-border px-2 py-3">{labels.row}</th>
            <th className="w-[22%] border-b border-border px-2 py-3">{labels.animal}</th>
            <th className="w-[13%] border-b border-border px-2 py-3">{labels.date}</th>
            <th className="w-[12%] border-b border-border px-2 py-3">{labels.weight}</th>
            <th className="w-[12%] border-b border-border px-2 py-3">{labels.source}</th>
            <th className="border-b border-border px-2 py-3">{labels.notes}</th>
            <th className="w-[17%] border-b border-border px-2 py-3">{labels.status}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const status = statusFor(row);
            const errors = errorsFor(row);
            const checkboxId = `weight-select-desktop-${row.weight.actionId}`;
            return (
              <tr key={row.weight.actionId} className="gandeo-motion-table-row align-top text-sm text-foreground">
                <td className="border-b border-border px-1 py-3">
                  <label htmlFor={checkboxId} className="flex size-11 cursor-pointer items-center justify-center rounded-xl focus-within:ring-2 focus-within:ring-ring">
                    <input
                      id={checkboxId}
                      type="checkbox"
                      aria-label={`${labels.selection} ${row.weight.sourceLocation.row}`}
                      checked={selectedIds.has(row.weight.actionId)}
                      disabled={!canEdit || row.blocked || row.duplicate}
                      onChange={(event) => toggleRow(row.weight.actionId, event.target.checked)}
                      className="h-5 w-5 rounded border-border text-primary focus:ring-primary disabled:opacity-40"
                    />
                  </label>
                </td>
                <td className="border-b border-border px-2 py-4 font-semibold">{row.weight.sourceLocation.row}</td>
                <td className="border-b border-border px-2 py-3">
                  <p className="mb-2 break-words font-semibold">{row.weight.animalEarTag || labels.unmatched}</p>
                  <SearchableSelect
                    aria-label={`${labels.chooseAnimal} ${row.weight.sourceLocation.row}`}
                    value={row.animalId}
                    disabled={!canEdit}
                    onValueChange={(value) => assignAnimal(row.weight, value)}
                    className="h-11 w-full min-w-0 rounded-xl border border-border bg-background px-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                  >
                    <option value="">{labels.chooseAnimal}</option>
                    {animals.map((animal) => (
                      <option key={animal.id} value={animal.id}>{animal.earTag}{animal.name ? ` · ${animal.name}` : ""}</option>
                    ))}
                  </SearchableSelect>
                </td>
                <td className="border-b border-border px-2 py-4">{formatDate(row.weight.weightDate, locale)}</td>
                <td className="border-b border-border px-2 py-4 font-semibold">{formatWeight(row.weight.weightKg, locale, labels.kilograms)}</td>
                <td className="border-b border-border px-2 py-4">{labels.sources[row.weight.source]}</td>
                <td className="border-b border-border px-2 py-4"><p className="break-words text-xs text-muted-foreground">{row.weight.notes || labels.noNotes}</p></td>
                <td className="border-b border-border px-2 py-3">
                  <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${status.className}`}>{status.label}</span>
                  {errors.map((error) => <p key={error} className="mt-1 text-xs leading-4 text-danger">{error}</p>)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div className="grid gap-3 md:hidden">
        {rows.map((row) => {
          const status = statusFor(row);
          const errors = errorsFor(row);
          const checkboxId = `weight-select-mobile-${row.weight.actionId}`;
          return (
            <article key={row.weight.actionId} className="min-w-0 rounded-2xl border border-border bg-card p-4 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wide text-primary">{labels.row} {row.weight.sourceLocation.row}</p>
                  <p className="mt-1 break-words font-bold text-foreground">{row.weight.animalEarTag || labels.unmatched}</p>
                </div>
                <label htmlFor={checkboxId} className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-xl focus-within:ring-2 focus-within:ring-ring">
                  <input
                    id={checkboxId}
                    type="checkbox"
                    aria-label={`${labels.selection} ${row.weight.sourceLocation.row}`}
                    checked={selectedIds.has(row.weight.actionId)}
                    disabled={!canEdit || row.blocked || row.duplicate}
                    onChange={(event) => toggleRow(row.weight.actionId, event.target.checked)}
                    className="h-5 w-5 rounded border-border text-primary focus:ring-primary disabled:opacity-40"
                  />
                </label>
              </div>

              <label className="mt-3 block text-sm font-semibold text-foreground">
                <span className="mb-2 block">{labels.animal}</span>
                <SearchableSelect
                  value={row.animalId}
                  disabled={!canEdit}
                  onValueChange={(value) => assignAnimal(row.weight, value)}
                  className="h-11 w-full min-w-0 rounded-xl border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  <option value="">{labels.chooseAnimal}</option>
                  {animals.map((animal) => (
                    <option key={animal.id} value={animal.id}>{animal.earTag}{animal.name ? ` · ${animal.name}` : ""}</option>
                  ))}
                </SearchableSelect>
              </label>

              <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div><dt className="text-xs font-semibold uppercase text-muted-foreground">{labels.date}</dt><dd className="mt-1 text-foreground">{formatDate(row.weight.weightDate, locale)}</dd></div>
                <div><dt className="text-xs font-semibold uppercase text-muted-foreground">{labels.weight}</dt><dd className="mt-1 font-semibold text-foreground">{formatWeight(row.weight.weightKg, locale, labels.kilograms)}</dd></div>
                <div><dt className="text-xs font-semibold uppercase text-muted-foreground">{labels.source}</dt><dd className="mt-1 text-foreground">{labels.sources[row.weight.source]}</dd></div>
                <div><dt className="text-xs font-semibold uppercase text-muted-foreground">{labels.notes}</dt><dd className="mt-1 break-words text-foreground">{row.weight.notes || labels.noNotes}</dd></div>
              </dl>

              <div className="mt-4">
                <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${status.className}`}>{status.label}</span>
                {errors.map((error) => <p key={error} className="mt-2 text-sm leading-5 text-danger">{error}</p>)}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
