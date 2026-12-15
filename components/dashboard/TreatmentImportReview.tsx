"use client";

import { useState } from "react";

import type { ExtractedTreatment } from "@/lib/ai/document-extraction.schema";
import type { Animal } from "@/lib/domain/animals/animal.types";
import { SearchableSelect } from "@/components/ui/SearchableSelect";

type TreatmentImportLabels = {
  title: string;
  description: string;
  row: string;
  exactEarTag: string;
  exactName: string;
  suggested: string;
  unmatched: string;
  chooseDecision: string;
  existing: string;
  create: string;
  discard: string;
  animal: string;
  chooseAnimal: string;
  correctedEarTag: string;
  medication: string;
  dose: string;
  administeredBy: string;
  missingDate: string;
  noMedication: string;
  noDose: string;
  source: string;
};

type TreatmentImportReviewProps = {
  treatments: ExtractedTreatment[];
  animals: Array<Pick<Animal, "id" | "earTag" | "name">>;
  labels: TreatmentImportLabels;
  canEdit: boolean;
};

type Decision = "" | "existing" | "create" | "discard";

function TreatmentRow({
  treatment,
  animals,
  labels,
  canEdit,
}: {
  treatment: ExtractedTreatment;
  animals: TreatmentImportReviewProps["animals"];
  labels: TreatmentImportLabels;
  canEdit: boolean;
}) {
  const resolution = treatment.animalResolution;
  const isExact = resolution?.kind === "ear_tag_exact" || resolution?.kind === "name_exact";
  const [decision, setDecision] = useState<Decision>(isExact ? "existing" : "");
  const suggestedAnimals = new Set(resolution?.suggestionIds ?? []);
  const orderedAnimals = [...animals].sort((left, right) => {
    const leftSuggested = suggestedAnimals.has(left.id) ? 1 : 0;
    const rightSuggested = suggestedAnimals.has(right.id) ? 1 : 0;
    return rightSuggested - leftSuggested || (left.earTag ?? '').localeCompare(right.earTag ?? '');
  });
  const resolutionText = resolution?.kind === "ear_tag_exact"
    ? labels.exactEarTag
    : resolution?.kind === "name_exact"
      ? labels.exactName
      : resolution?.kind === "suggested"
        ? labels.suggested
        : labels.unmatched;
  const actionId = treatment.actionId ?? "";

  return (
    <article className="min-w-0 rounded-2xl border border-border bg-card p-4 shadow-sm">
      <div className="flex min-w-0 flex-col gap-1">
        <p className="text-xs font-semibold uppercase tracking-wide text-primary">
          {labels.row} {treatment.source?.row ?? "–"}
        </p>
        <h4 className="break-words text-base font-bold text-foreground">
          {treatment.description || treatment.type}
        </h4>
        <p className="break-words text-sm text-muted-foreground">
          {treatment.animalEarTag || treatment.animalName || labels.unmatched}
        </p>
      </div>

      <div className="mt-3 grid min-w-0 gap-2 text-sm text-muted-foreground sm:grid-cols-2">
        <p className="break-words"><strong>{labels.medication}:</strong> {treatment.medicationName || labels.noMedication}</p>
        <p className="break-words"><strong>{labels.dose}:</strong> {treatment.dosage || labels.noDose}</p>
        {treatment.administeredBy ? <p className="break-words"><strong>{labels.administeredBy}:</strong> {treatment.administeredBy}</p> : null}
        {treatment.source ? <p className="break-words"><strong>{labels.source}:</strong> {treatment.source.section}</p> : null}
      </div>

      {!treatment.treatmentDate ? (
        <p className="mt-3 rounded-xl border border-danger/30 bg-danger-muted p-3 text-sm text-danger">
          {labels.missingDate}
        </p>
      ) : null}

      <p className="mt-3 rounded-xl bg-muted p-3 text-sm text-foreground">{resolutionText}</p>

      <label className="mt-4 block text-sm font-semibold text-foreground">
        <span className="mb-2 block">{labels.chooseDecision}</span>
        <SearchableSelect
          required
          disabled={!canEdit}
          name={`treatmentDecision:${actionId}`}
          value={decision}
          onValueChange={(value) => setDecision(value as Decision)}
          className="h-12 w-full rounded-xl border border-border bg-background px-3 text-foreground"
        >
          <option value="" disabled>{labels.chooseDecision}</option>
          <option value="existing">{labels.existing}</option>
          <option value="create">{labels.create}</option>
          <option value="discard">{labels.discard}</option>
        </SearchableSelect>
      </label>

      {decision === "existing" ? (
        <label className="mt-3 block text-sm font-semibold text-foreground">
          <span className="mb-2 block">{labels.animal}</span>
          <SearchableSelect
            required
            disabled={!canEdit}
            name={`treatmentAnimal:${actionId}`}
            defaultValue={resolution?.animalId ?? ""}
            className="h-12 w-full rounded-xl border border-border bg-background px-3 text-foreground"
          >
            <option value="" disabled>{labels.chooseAnimal}</option>
            {orderedAnimals.map((animal) => (
              <option key={animal.id} value={animal.id}>
                {animal.earTag}{animal.name ? ` · ${animal.name}` : ""}
              </option>
            ))}
          </SearchableSelect>
        </label>
      ) : null}

      {decision === "create" ? (
        <label className="mt-3 block text-sm font-semibold text-foreground">
          <span className="mb-2 block">{labels.correctedEarTag}</span>
          <input
            required
            disabled={!canEdit}
            name={`treatmentEarTag:${actionId}`}
            defaultValue={treatment.animalEarTag ?? ""}
            className="h-12 w-full rounded-xl border border-border bg-background px-3 text-foreground"
          />
        </label>
      ) : null}
    </article>
  );
}

export function TreatmentImportReview({
  treatments,
  animals,
  labels,
  canEdit,
}: TreatmentImportReviewProps) {
  return (
    <section className="min-w-0 space-y-3">
      <div>
        <h3 className="text-lg font-bold text-foreground">{labels.title}</h3>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">{labels.description}</p>
      </div>
      {treatments.map((treatment) => (
        <TreatmentRow
          key={treatment.actionId}
          treatment={treatment}
          animals={animals}
          labels={labels}
          canEdit={canEdit}
        />
      ))}
    </section>
  );
}
