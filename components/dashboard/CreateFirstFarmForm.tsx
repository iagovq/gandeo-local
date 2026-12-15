"use client";

import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import { createFirstFarm } from "@/app/dashboard/actions";
import { FarmProductionTypePicker } from "@/components/dashboard/FarmProductionTypePicker";
import type { Locale } from "@/lib/i18n/config";
import type { Messages } from "@/lib/i18n/request";

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="h-11 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-background disabled:opacity-70"
    >
      {label}
    </button>
  );
}

function AnimationOverlay({ locale }: { locale: Locale }) {
  const { pending } = useFormStatus();

  if (!pending) return null;

  return (
    <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-card/95 backdrop-blur-sm animate-in fade-in duration-500 rounded-[1.75rem]">
      <div className="relative">
        <div className="absolute -inset-4 animate-pulse rounded-full bg-primary/20 blur-xl" />
        <div className="relative flex h-20 w-20 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-xl">
          <Loader2 className="h-10 w-10 animate-spin" />
        </div>
      </div>
      <div className="text-center mt-6">
        <h3 className="text-xl font-bold tracking-tight text-foreground">
          {locale === "gl" ? "Creando a túa explotación..." : "Creando tu explotación..."}
        </h3>
        <p className="mt-2 text-sm text-muted-foreground">
          {locale === "gl"
            ? "Preparando o teu novo espazo de traballo."
            : "Preparando tu nuevo espacio de trabajo."}
        </p>
      </div>
    </div>
  );
}

type CreateFirstFarmFormProps = {
  locale: Locale;
  dashboard: Messages["dashboard"];
};

export function CreateFirstFarmForm({ locale, dashboard }: CreateFirstFarmFormProps) {
  return (
    <form action={createFirstFarm} className="mt-8 grid gap-5 relative">
      <AnimationOverlay locale={locale} />
      
      <input type="hidden" name="locale" value={locale} />
      <FarmProductionTypePicker labels={dashboard.productionProfile} />
      <label className="block">
        <span className="mb-2 block text-sm font-medium text-foreground">
          {dashboard.fields.name}
        </span>
        <input
          required
          name="name"
          placeholder={dashboard.placeholders.name}
          className="h-11 w-full rounded-md border border-border bg-card px-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground/65 focus:border-primary focus:ring-2 focus:ring-ring/25"
        />
      </label>

      <div className="grid gap-5 md:grid-cols-2">
        <label className="block">
          <span className="mb-2 block text-sm font-medium text-foreground">
            {dashboard.fields.province}
          </span>
          <input
            name="province"
            placeholder={dashboard.placeholders.province}
            className="h-11 w-full rounded-md border border-border bg-card px-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground/65 focus:border-primary focus:ring-2 focus:ring-ring/25"
          />
        </label>

        <label className="block">
          <span className="mb-2 block text-sm font-medium text-foreground">
            {dashboard.fields.municipality}
          </span>
          <input
            name="municipality"
            placeholder={dashboard.placeholders.municipality}
            className="h-11 w-full rounded-md border border-border bg-card px-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground/65 focus:border-primary focus:ring-2 focus:ring-ring/25"
          />
        </label>
      </div>

      <label className="block">
        <span className="mb-2 block text-sm font-medium text-foreground">
          {dashboard.fields.rega}
        </span>
        <input
          required
          name="rega"
          placeholder={dashboard.placeholders.rega}
          className="h-11 w-full rounded-md border border-border bg-card px-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground/65 focus:border-primary focus:ring-2 focus:ring-ring/25"
        />
      </label>

      <SubmitButton label={dashboard.createFarm} />
    </form>
  );
}
