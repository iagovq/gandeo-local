'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ChevronDown, ChevronRight, FileText, CheckCircle2, Circle, ExternalLink } from 'lucide-react';

import { DashboardContextLink } from '@/components/navigation/DashboardContextLink';
import type { SubsidyReadinessSummary } from '@/lib/domain/subsidies/subsidy.types';
import type { UgmKpi } from '@/lib/domain/animals/ugm.service';
import type { Locale } from '@/lib/i18n/config';
import { localizePath } from '@/lib/i18n/navigation';
import type { getMessages } from '@/lib/i18n/request';

type SubsidiesLabels = ReturnType<typeof getMessages>['dashboard']['subsidies'];

type SubsidiesReadinessPanelProps = {
  locale: Locale;
  farmId: string;
  summary: SubsidyReadinessSummary;
  labels: SubsidiesLabels;
  documentTypeLabels: Record<string, string>;
  showDetailLink?: boolean;
  ugmKpi?: UgmKpi | null;
  compact?: boolean;
  preview?: boolean;
};

function progressTone(percent: number) {
  if (percent >= 75) return 'bg-primary';
  if (percent >= 40) return 'bg-warning';
  return 'bg-muted-foreground';
}

function statusTone(status: 'ready' | 'in_progress' | 'missing') {
  if (status === 'ready') return 'bg-primary/10 text-primary';
  if (status === 'in_progress') return 'bg-warning-muted text-warning';
  return 'bg-muted/50 text-muted-foreground';
}

function priorityTone(priority: 'high' | 'medium' | 'low') {
  if (priority === 'high') return 'text-danger';
  if (priority === 'medium') return 'text-warning';
  return 'text-muted-foreground';
}

export function SubsidiesReadinessPanel({
  locale,
  farmId,
  summary,
  labels,
  documentTypeLabels,
  showDetailLink = true,
  ugmKpi,
  compact = false,
  preview = false,
}: SubsidiesReadinessPanelProps) {
  const detailHref = `${localizePath(locale, '/dashboard/subsidies')}?farm=${farmId}`;
  const sourceHref = `${localizePath(locale, '/dashboard/tools')}?farm=${encodeURIComponent(farmId)}#subsidies`;
  const [expandedPrograms, setExpandedPrograms] = useState<Record<string, boolean>>({});

  const toggleProgram = (key: string) => {
    setExpandedPrograms((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  if (preview) {
    const programCount = summary.readyPrograms + summary.inProgressPrograms;

    return (
      <section
        id="subsidies-preview"
        className="gandeo-surface min-w-0 overflow-hidden rounded-[2rem] border border-border bg-card shadow-sm"
        aria-label={labels.eyebrow}
      >
        <div className="flex flex-col gap-4 p-5 md:flex-row md:items-center md:p-7">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-primary/12 text-primary ring-1 ring-inset ring-primary/15">
              <FileText className="h-6 w-6" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary/80">{labels.eyebrow}</p>
              <h3 className="mt-1 text-xl font-extrabold tracking-tight text-foreground md:text-2xl">{labels.title}</h3>
              <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">{labels.previewDescription}</p>
              <div className="mt-4 flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold text-muted-foreground">
                <span className="text-primary">{labels.previewReady.replace('{percent}', String(summary.readyPercent))}</span>
                <span>{labels.previewPrograms.replace('{count}', String(programCount))}</span>
                <span>{labels.previewRequirements.replace('{ready}', String(summary.readyRequirements)).replace('{total}', String(summary.totalRequirements))}</span>
                {summary.highPriorityPrograms > 0 ? (
                  <span className="text-warning">
                    {labels.previewPriority.replace('{count}', String(summary.highPriorityPrograms))}
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          <DashboardContextLink
            href={detailHref}
            returnTo={sourceHref}
            prefetch
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:self-center"
          >
            {labels.open}
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </DashboardContextLink>
        </div>
      </section>
    );
  }

  if (compact) {
    return (
      <section className="mt-8 rounded-[1.75rem] border border-border bg-card p-5 shadow-sm md:p-6">
        <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary/80">
              {labels.eyebrow}
            </p>
            <h3 className="mt-2 text-2xl font-bold tracking-tight text-foreground">
              {labels.readinessCompactTitle}
            </h3>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
              {labels.readinessCompactDescription}
            </p>
          </div>
          <span className="w-fit rounded-full bg-muted/60 px-3 py-1.5 text-xs font-bold text-muted-foreground">
            {summary.readyPercent}% {labels.readyScore.toLowerCase()}
          </span>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-border/50 bg-background/30 p-4">
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{labels.highPriority}</p>
            <p className="mt-2 text-2xl font-bold text-foreground">{summary.highPriorityPrograms}</p>
          </div>
          <div className="rounded-xl border border-border/50 bg-background/30 p-4">
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{labels.confirmedDocuments}</p>
            <p className="mt-2 text-2xl font-bold text-foreground">{summary.confirmedDocuments}</p>
          </div>
          {ugmKpi ? (
            <div className="rounded-xl border border-border/50 bg-background/30 p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{labels.livestockLoad}</p>
              <p className="mt-2 text-2xl font-bold text-foreground">
                {ugmKpi.ugmPerHectare ?? '-'} <span className="text-sm text-muted-foreground">{labels.livestockLoadUnit}</span>
              </p>
            </div>
          ) : null}
        </div>

        <div className="mt-5 rounded-xl border border-border/50 bg-background/30 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="font-semibold text-foreground">
              {labels.readinessMissingSummary.replace('{count}', String(summary.highPriorityPrograms))}
            </span>
            <span className="text-xs font-bold text-muted-foreground">
              {summary.readyRequirements}/{summary.totalRequirements} {labels.requirementsShort}
            </span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-border/60">
            <div className={`h-full ${progressTone(summary.readyPercent)}`} style={{ width: `${summary.readyPercent}%` }} />
          </div>
        </div>

        <details className="mt-4 rounded-xl border border-border/50 bg-background/20">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 text-sm font-bold text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
            <span>{labels.readinessDetails}</span>
            <ChevronDown className="h-4 w-4 text-muted-foreground" />
          </summary>
          <div className="grid gap-3 border-t border-border/40 p-4 sm:grid-cols-2">
            {summary.programs.map((program) => {
              const programLabels = labels.programs[program.key];

              return (
                <div key={program.key} className="rounded-xl border border-border/40 bg-background/40 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-foreground">{programLabels.title}</p>
                      <p className={`mt-1 text-xs font-semibold ${priorityTone(program.priority)}`}>
                        {labels.priorities[program.priority]}
                      </p>
                    </div>
                    <span className="text-sm font-bold text-muted-foreground">{program.readyPercent}%</span>
                  </div>
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-border/60">
                    <div className={`h-full ${progressTone(program.readyPercent)}`} style={{ width: `${program.readyPercent}%` }} />
                  </div>
                  {program.nextRequirementKeys.length > 0 ? (
                    <p className="mt-3 text-xs leading-5 text-muted-foreground">
                      {labels.prepareRequirement.replace(
                        '{requirement}',
                        labels.requirementsList[program.nextRequirementKeys[0]],
                      )}
                    </p>
                  ) : (
                    <p className="mt-3 text-xs font-semibold text-primary">{labels.readyToReview}</p>
                  )}
                </div>
              );
            })}
          </div>
        </details>

        <p className="mt-5 rounded-xl border border-border bg-muted/35 p-4 text-sm leading-6 text-muted-foreground">
          {labels.disclaimer}
        </p>
      </section>
    );
  }

  return (
    <div className="rounded-[1.75rem] border border-border bg-card p-5 shadow-sm">
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary/80">
            {labels.eyebrow}
          </p>
          <h3 className="mt-2 text-2xl font-bold tracking-tight text-foreground">
            {labels.title}
          </h3>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
            {labels.description}
          </p>
        </div>
        {showDetailLink ? (
          <Link
            href={detailHref}
            className="inline-flex h-10 w-fit items-center rounded-full border border-border bg-background px-4 text-sm font-semibold text-primary transition hover:bg-muted focus:outline-none focus:ring-2 focus:ring-ring"
          >
            {labels.open}
          </Link>
        ) : null}
      </div>

      <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex flex-col gap-1 border-l-2 border-primary/20 pl-4">
          <p className="text-sm font-semibold text-muted-foreground">{labels.readyScore}</p>
          <p className="text-3xl font-bold tracking-tight text-foreground">{summary.readyPercent}%</p>
        </div>
        <div className="flex flex-col gap-1 border-l-2 border-border/40 pl-4">
          <p className="text-sm font-semibold text-muted-foreground">{labels.activePrograms}</p>
          <p className="text-3xl font-bold tracking-tight text-foreground">
            {summary.readyPrograms + summary.inProgressPrograms}
          </p>
        </div>
        <div className="flex flex-col gap-1 border-l-2 border-border/40 pl-4">
          <p className="text-sm font-semibold text-muted-foreground">{labels.highPriority}</p>
          <p className="text-3xl font-bold tracking-tight text-foreground">
            {summary.highPriorityPrograms}
          </p>
        </div>
        <div className="flex flex-col gap-1 border-l-2 border-border/40 pl-4">
          <p className="text-sm font-semibold text-muted-foreground">{labels.confirmedDocuments}</p>
          <p className="text-3xl font-bold tracking-tight text-foreground">{summary.confirmedDocuments}</p>
        </div>
        {ugmKpi ? (
          <div className="flex flex-col gap-1 border-l-2 border-border/40 pl-4">
            <p className="text-sm font-semibold text-muted-foreground">{labels.livestockLoad}</p>
            <div className="flex items-baseline gap-1">
              <p className="text-3xl font-bold tracking-tight text-foreground">{ugmKpi.ugmPerHectare ?? '-'}</p>
              <span className="text-sm font-bold text-muted-foreground">{labels.livestockLoadUnit}</span>
            </div>
            <p className="text-xs text-muted-foreground">
              {labels.livestockLoadSummary
                .replace('{ugm}', String(ugmKpi.totalUgm))
                .replace('{hectares}', String(ugmKpi.totalHectares))}
            </p>
          </div>
        ) : null}
      </div>

      <section className="mt-10 border-t border-border/40 pt-8">
        <div className="mb-6 flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
          <div>
            <h4 className="text-lg font-bold text-foreground">{labels.pipelineTitle}</h4>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              {labels.pipelineDescription}
            </p>
          </div>
          <span className="rounded-full bg-muted/50 px-3 py-1 text-xs font-bold text-muted-foreground">
            {summary.readyRequirements}/{summary.totalRequirements} {labels.requirementsShort}
          </span>
        </div>
      </section>

      <div className="flex flex-col gap-4">
        {summary.programs.map((program) => {
          const programLabels = labels.programs[program.key];
          const isExpanded = expandedPrograms[program.key] ?? false;

          return (
            <article
              key={program.key}
              className={`rounded-2xl border transition-colors ${isExpanded ? 'border-primary/30 bg-primary/5' : 'border-border/40 bg-background/30 hover:bg-muted/30'}`}
            >
              <button 
                type="button"
                aria-expanded={isExpanded}
                aria-controls={`subsidy-program-${program.key}`}
                onClick={() => toggleProgram(program.key)}
                className="flex w-full items-start justify-between gap-4 rounded-2xl p-5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-background px-2.5 py-1 text-[11px] font-bold text-muted-foreground border border-border/50">
                      {labels.categories[program.category]}
                    </span>
                    <span className={`flex items-center gap-1.5 text-[11px] font-bold ${priorityTone(program.priority)}`}>
                      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
                      {labels.priorities[program.priority]}
                    </span>
                  </div>
                  <h4 className="mt-2 text-lg font-bold text-foreground">{programLabels.title}</h4>
                  
                  {!isExpanded && (
                    <div className="mt-3 flex items-center gap-4 max-w-sm">
                      <div className="flex-1 h-1.5 rounded-full bg-border/60 overflow-hidden">
                        <div
                          className={`h-full ${progressTone(program.readyPercent)}`}
                          style={{ width: `${program.readyPercent}%` }}
                        />
                      </div>
                      <span className="text-xs font-semibold text-muted-foreground">
                        {program.readyPercent}%
                      </span>
                    </div>
                  )}
                </div>
                
                <div className="flex items-center gap-3">
                  <span className={`hidden sm:flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${statusTone(program.status)}`}>
                    {labels.statuses[program.status]}
                  </span>
                  <div className="rounded-full bg-background p-1.5 border border-border/50 text-muted-foreground">
                    {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                  </div>
                </div>
              </button>

              {isExpanded && (
                <div
                  id={`subsidy-program-${program.key}`}
                  className="px-5 pb-6 pt-2 animate-in slide-in-from-top-2 fade-in duration-200"
                >
                  <p className="max-w-3xl text-sm leading-6 text-muted-foreground mb-6">
                    {programLabels.description}
                  </p>
                  <div className="mb-6 rounded-xl border border-border/40 bg-background/50 p-4">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-primary">
                      {labels.officialSources}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {program.sourceReferences.map((source) => (
                        <a
                          key={`${program.key}-${source.url}`}
                          href={source.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground transition hover:border-primary/40 hover:text-primary"
                        >
                          {source.label}
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      ))}
                    </div>
                  </div>
                  
                  <div className="mb-6 flex items-center gap-4 max-w-md">
                    <div className="flex-1 h-2 rounded-full bg-border/60 overflow-hidden">
                      <div
                        className={`h-full ${progressTone(program.readyPercent)}`}
                        style={{ width: `${program.readyPercent}%` }}
                      />
                    </div>
                    <div className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                      <span>{labels.completedRequirements
                        .replace('{ready}', String(program.readyCount))
                        .replace('{total}', String(program.totalCount))}</span>
                    </div>
                  </div>

                  <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
                    <ul className="space-y-3">
                    {program.requirements.map((requirement) => {
                      const requirementLabels = labels.requirementsList[requirement.key];
                      const isReady = requirement.status === 'ready';

                      return (
                          <li
                            key={requirement.key}
                            className="flex items-center justify-between gap-3 rounded-xl border border-border/40 bg-background px-4 py-3"
                          >
                            <div className="flex items-center gap-3">
                              {isReady ? (
                                <CheckCircle2 className="h-5 w-5 text-primary shrink-0" />
                              ) : (
                                <Circle className="h-5 w-5 text-muted-foreground/40 shrink-0" />
                              )}
                              <div>
                                <p className={`text-sm font-semibold ${isReady ? 'text-foreground' : 'text-foreground/80'}`}>
                                  {requirementLabels}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  {requirement.documentCount > 0
                                    ? labels.documentCount.replace('{count}', String(requirement.documentCount))
                                    : labels.missing}
                                </p>
                                {requirement.sourceReferences.length > 0 ? (
                                  <div className="mt-1 flex flex-wrap gap-x-2 gap-y-1 text-[11px] font-medium text-muted-foreground">
                                    <span>{labels.requirementSource}:</span>
                                    {requirement.sourceReferences.slice(0, 2).map((source) => (
                                      <a
                                        key={`${requirement.key}-${source.url}`}
                                        href={source.url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex items-center gap-1 underline-offset-2 hover:text-primary hover:underline"
                                      >
                                        {source.label}
                                        <ExternalLink className="h-3 w-3" />
                                      </a>
                                    ))}
                                  </div>
                                ) : null}
                              </div>
                            </div>
                            <span
                              className={`flex items-center gap-1.5 rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wider ${
                                isReady
                                  ? 'bg-primary/10 text-primary'
                                  : 'bg-warning-muted text-warning'
                              }`}
                            >
                              {isReady ? labels.ready : labels.review}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                    <div className="rounded-xl border border-border/40 bg-background/50 p-5 h-fit">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-primary mb-3">
                        {labels.nextSteps}
                      </p>
                      {program.nextRequirementKeys.length > 0 ? (
                        <ul className="space-y-2">
                          {program.nextRequirementKeys.map((requirementKey) => (
                            <li key={requirementKey} className="flex items-start gap-2 text-sm font-medium text-foreground">
                              <span className="text-primary mt-0.5">•</span>
                              {labels.prepareRequirement.replace(
                                '{requirement}',
                                labels.requirementsList[requirementKey],
                              )}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <div className="flex items-center gap-2 text-primary">
                          <CheckCircle2 className="h-5 w-5" />
                          <p className="text-sm font-bold">{labels.readyToReview}</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>

      <section className="mt-10 border-t border-border/40 pt-8">
        <article className="w-full">
          <div className="flex items-center gap-2 mb-2">
            <FileText className="h-5 w-5 text-primary" />
            <h4 className="text-base font-bold text-foreground">{labels.evidenceTitle}</h4>
          </div>
          <p className="text-sm leading-6 text-muted-foreground mb-6">
            {labels.evidenceDescription}
          </p>
          
          {summary.evidenceDocuments.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {summary.evidenceDocuments.map((document) => (
                <Link
                  key={document.id}
                  href={`${localizePath(locale, '/dashboard/documents')}/${document.id}?farm=${farmId}`}
                  className="group flex flex-col justify-between gap-3 rounded-xl border border-border/40 bg-background/30 p-4 transition-all hover:border-primary/40 hover:bg-muted/40 hover:shadow-sm"
                >
                  <span className="font-semibold text-foreground line-clamp-2 group-hover:text-primary transition-colors">{document.title}</span>
                  <div className="flex items-center justify-between">
                    <span className="rounded-md bg-muted px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      {document.documentDate ?? documentTypeLabels[document.documentType] ?? documentTypeLabels.unknown}
                    </span>
                    <ChevronRight className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border/60 py-10">
              <FileText className="h-8 w-8 text-muted-foreground/30 mb-3" />
              <p className="text-sm font-medium text-muted-foreground">
                {labels.noEvidence}
              </p>
            </div>
          )}
        </article>
      </section>

      <p className="mt-8 rounded-2xl border border-border bg-muted/35 p-4 text-sm leading-6 text-muted-foreground">
        {labels.disclaimer}
      </p>
    </div>
  );
}
