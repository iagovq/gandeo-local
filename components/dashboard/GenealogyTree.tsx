'use client';

import { GitBranch, Pencil, Plus, Users } from 'lucide-react';

import type { AnimalGenealogy, GenealogyAnimalNode } from '@/lib/domain/animals/genealogy.service';
import type { Messages } from '@/lib/i18n/request';

type GenealogyTreeProps = {
  genealogy: AnimalGenealogy;
  labels: Messages['dashboard']['animals']['detail']['genealogy'];
  onSelectAnimal?: (animalId: string) => void;
  isEditMode?: boolean;
  editLabel?: string;
  onEditAnimal?: (animalId: string) => void;
  addLabel?: string;
  onAddAncestor?: (role: GenealogyNodeRole) => void;
};

type NodeVariant = 'ancestor' | 'parent' | 'current' | 'descendant';
export type GenealogyNodeRole = 'grandmother' | 'mother' | 'father';

const nodeStyles: Record<NodeVariant, string> = {
  ancestor: 'border-border/80 bg-card/70',
  parent: 'border-primary/25 bg-card/85 shadow-sm',
  current: 'border-primary/45 bg-gradient-to-br from-primary/15 via-card to-muted/30 shadow-lg ring-1 ring-primary/15',
  descendant: 'border-border bg-card/80 hover:border-primary/35 hover:bg-primary/5',
};

const markerStyles: Record<NodeVariant, string> = {
  ancestor: 'bg-muted text-muted-foreground',
  parent: 'bg-primary/10 text-primary',
  current: 'bg-primary text-primary-foreground shadow-sm',
  descendant: 'bg-muted text-primary',
};

function nodeMarker(node: GenealogyAnimalNode | null) {
  if (!node) return '—';
  return node.earTag?.slice(-2).toUpperCase() ?? '—';
}

function nodeDescription(node: GenealogyAnimalNode) {
  return [node.name, node.breed, node.birthDate].filter(Boolean).join(' · ') || '—';
}

function NodeCard({
  node,
  variant,
  relationship,
  onSelectAnimal,
  isEditMode = false,
  editLabel,
  onEditAnimal,
  addLabel,
  onAddAncestor,
  role,
}: {
  node: GenealogyAnimalNode | null;
  variant: NodeVariant;
  relationship?: string;
  onSelectAnimal?: (animalId: string) => void;
  isEditMode?: boolean;
  editLabel?: string;
  onEditAnimal?: (animalId: string) => void;
  addLabel?: string;
  onAddAncestor?: (role: GenealogyNodeRole) => void;
  role?: GenealogyNodeRole;
}) {
  const nodeKey = node?.animalId ?? `${variant}-${node?.earTag ?? 'empty'}`;
  const canEditNode = Boolean(
    node?.animalId
      && isEditMode
      && editLabel
      && onEditAnimal
      && (variant === 'ancestor' || variant === 'parent'),
  );
  const canAddNode = Boolean(!node?.animalId && isEditMode && addLabel && onAddAncestor && role);
  const content = (
    <div className="min-w-0 space-y-3">
      {relationship ? (
        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
          {relationship}
        </p>
      ) : null}
      <div className="flex min-w-0 items-center gap-3">
        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-xs font-black tracking-wide ${markerStyles[variant]}`}>
          {nodeMarker(node)}
        </span>
        <span className="min-w-0 text-left">
          <span className="block break-words text-sm font-bold text-foreground">{node?.earTag ?? '—'}</span>
          <span className="mt-1 block break-words text-xs text-muted-foreground">{node ? nodeDescription(node) : 'Sin registrar'}</span>
        </span>
      </div>
    </div>
  );

  const ariaLabel = `${relationship ? `${relationship}: ` : ''}${node?.earTag ?? 'Sin registrar'}`;
  const className = `gandeo-motion-panel min-h-[6.5rem] w-full rounded-2xl border p-4 text-left ${node?.animalId ? 'transition hover:-translate-y-0.5 focus:outline-none focus:ring-2 focus:ring-primary/30' : ''} ${nodeStyles[variant]}`;

  if (node?.animalId && canEditNode) {
    return (
      <div
        role="treeitem"
        data-genealogy-node={nodeKey}
        className={`${className} flex items-start gap-3`}
        aria-label={ariaLabel}
        aria-selected={variant === 'current'}
      >
        <button
          type="button"
          onClick={() => onSelectAnimal?.(node.animalId as string)}
          className="min-w-0 flex-1 rounded-xl text-left focus:outline-none focus:ring-2 focus:ring-primary/30"
          aria-label={ariaLabel}
        >
          {content}
        </button>
        <button
          type="button"
          data-genealogy-edit={nodeKey}
          onClick={(event) => {
            event.stopPropagation();
            onEditAnimal?.(node.animalId as string);
          }}
          className="gandeo-touch-target inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full border border-primary/25 px-3 text-primary transition hover:bg-primary/10 focus:outline-none focus:ring-2 focus:ring-primary/25"
          aria-label={`${editLabel}: ${node.earTag}`}
          title={editLabel}
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">{editLabel}</span>
        </button>
      </div>
    );
  }

  if (node?.animalId) {
    return (
      <button
        type="button"
        role="treeitem"
        data-genealogy-node={nodeKey}
        onClick={() => onSelectAnimal?.(node.animalId as string)}
        className={className}
        aria-label={ariaLabel}
        aria-selected={variant === 'current'}
      >
        {content}
      </button>
    );
  }

  if (canAddNode) {
    return (
      <div
        role="treeitem"
        data-genealogy-node={nodeKey}
        className={`${className} flex flex-col justify-between gap-4`}
        aria-label={ariaLabel}
        aria-selected={false}
      >
        {content}
        <button
          type="button"
          data-genealogy-add={role}
          onClick={() => onAddAncestor?.(role as GenealogyNodeRole)}
          className="gandeo-touch-target inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-full border border-primary/25 px-3 text-sm font-bold text-primary transition hover:bg-primary/10 focus:outline-none focus:ring-2 focus:ring-primary/25"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          {addLabel}
        </button>
      </div>
    );
  }

  return (
    <div
      role="treeitem"
      data-genealogy-node={nodeKey}
      className={className}
      aria-label={ariaLabel}
      aria-selected={variant === 'current'}
    >
      {content}
    </div>
  );
}

function TreeConnector({
  kind,
  hasGrandmother,
  hasMother,
  hasFather,
}: {
  kind: 'maternal' | 'parents';
  hasGrandmother?: boolean;
  hasMother?: boolean;
  hasFather?: boolean;
}) {
  const path = kind === 'maternal'
    ? hasGrandmother && hasMother
      ? 'M50 0 V22 H25 V100'
      : null
    : hasMother && hasFather
      ? 'M25 0 V22 H75 V0 M50 22 V100'
      : hasMother
        ? 'M25 0 V22 H50 V100'
        : hasFather
          ? 'M75 0 V22 H50 V100'
          : null;

  if (!path) return <div className="h-6" aria-hidden="true" />;

  return (
    <div className="relative h-12 w-full" aria-hidden="true">
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="h-full w-full overflow-visible text-primary/35"
        focusable="false"
      >
        <path
          d={path}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  );
}

function MobileConnector() {
  return (
    <div className="flex h-7 justify-center" aria-hidden="true">
      <span className="w-px bg-primary/35" />
    </div>
  );
}

function MobileParents({
  genealogy,
  labels,
  onSelectAnimal,
  isEditMode,
  editLabel,
  onEditAnimal,
  addLabel,
  onAddAncestor,
}: {
  genealogy: AnimalGenealogy;
  labels: Messages['dashboard']['animals']['detail']['genealogy'];
  onSelectAnimal?: (animalId: string) => void;
  isEditMode?: boolean;
  editLabel?: string;
  onEditAnimal?: (animalId: string) => void;
  addLabel?: string;
  onAddAncestor?: (role: GenealogyNodeRole) => void;
}) {
  return (
    <div data-genealogy-level="parents" className="rounded-3xl border border-border/80 bg-muted/15 p-3">
      <p className="mb-3 text-center text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
        {labels.parentsGroup}
      </p>
      <div className="grid min-w-0 gap-3">
        <NodeCard node={genealogy.mother} variant="parent" role="mother" relationship={labels.mother} onSelectAnimal={onSelectAnimal} isEditMode={isEditMode} editLabel={editLabel} onEditAnimal={onEditAnimal} addLabel={addLabel} onAddAncestor={onAddAncestor} />
        <NodeCard node={genealogy.father} variant="parent" role="father" relationship={labels.father} onSelectAnimal={onSelectAnimal} isEditMode={isEditMode} editLabel={editLabel} onEditAnimal={onEditAnimal} addLabel={addLabel} onAddAncestor={onAddAncestor} />
      </div>
    </div>
  );
}

export function GenealogyTree({ genealogy, labels, onSelectAnimal, isEditMode = false, editLabel, onEditAnimal, addLabel, onAddAncestor }: GenealogyTreeProps) {
  const hasParents = Boolean(genealogy.mother || genealogy.father);

  return (
    <div className="gandeo-genealogy min-w-0 space-y-4" role="tree" aria-label={labels.current}>
      <section data-genealogy-section="ancestry" className="min-w-0 overflow-x-auto rounded-3xl border border-border bg-gradient-to-br from-muted/35 via-background to-primary/5">
        <div className="min-w-0 p-4 sm:p-7">
          <header className="flex min-w-0 items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-2xl bg-primary/10 text-primary"><GitBranch className="h-5 w-5" aria-hidden="true" /></span>
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">{labels.current}</p>
                <p className="mt-1 break-words text-sm font-semibold text-foreground">{genealogy.animal.earTag}</p>
              </div>
            </div>
            <span className="hidden rounded-full border border-border bg-card/60 px-3 py-1.5 text-xs font-semibold text-muted-foreground sm:inline-flex">{genealogy.animal.name ?? genealogy.animal.breed ?? '—'}</span>
          </header>

          <div className="mx-auto mt-6 min-w-0 max-w-3xl sm:mt-8">
            <div className="hidden sm:block">
              <div data-genealogy-level="grandmother" className="mx-auto w-full max-w-sm min-w-0">
                <NodeCard node={genealogy.maternalGrandmother} variant="ancestor" role="grandmother" relationship={labels.grandmother} onSelectAnimal={onSelectAnimal} isEditMode={isEditMode} editLabel={editLabel} onEditAnimal={onEditAnimal} addLabel={addLabel} onAddAncestor={onAddAncestor} />
              </div>

              <TreeConnector kind="maternal" hasGrandmother={Boolean(genealogy.maternalGrandmother)} hasMother={Boolean(genealogy.mother)} />

              <div data-genealogy-level="parents" className="grid min-w-0 grid-cols-2">
                <div className="min-w-0 px-2.5"><NodeCard node={genealogy.mother} variant="parent" role="mother" relationship={labels.mother} onSelectAnimal={onSelectAnimal} isEditMode={isEditMode} editLabel={editLabel} onEditAnimal={onEditAnimal} addLabel={addLabel} onAddAncestor={onAddAncestor} /></div>
                <div className="min-w-0 px-2.5"><NodeCard node={genealogy.father} variant="parent" role="father" relationship={labels.father} onSelectAnimal={onSelectAnimal} isEditMode={isEditMode} editLabel={editLabel} onEditAnimal={onEditAnimal} addLabel={addLabel} onAddAncestor={onAddAncestor} /></div>
              </div>

              <TreeConnector kind="parents" hasMother={Boolean(genealogy.mother)} hasFather={Boolean(genealogy.father)} />

              <div data-genealogy-level="current" className="mx-auto w-full max-w-sm min-w-0">
                <NodeCard node={genealogy.animal} variant="current" relationship={labels.current} onSelectAnimal={onSelectAnimal} />
              </div>
            </div>

            <div className="sm:hidden">
              <div data-genealogy-level="grandmother" className="mx-auto w-full min-w-0">
                <NodeCard node={genealogy.maternalGrandmother} variant="ancestor" role="grandmother" relationship={labels.grandmother} onSelectAnimal={onSelectAnimal} isEditMode={isEditMode} editLabel={editLabel} onEditAnimal={onEditAnimal} addLabel={addLabel} onAddAncestor={onAddAncestor} />
              </div>

              {genealogy.maternalGrandmother && genealogy.mother ? <MobileConnector /> : null}
              <MobileParents genealogy={genealogy} labels={labels} onSelectAnimal={onSelectAnimal} isEditMode={isEditMode} editLabel={editLabel} onEditAnimal={onEditAnimal} addLabel={addLabel} onAddAncestor={onAddAncestor} />
              {hasParents ? <MobileConnector /> : null}

              <div data-genealogy-level="current" className="mx-auto w-full min-w-0">
                <NodeCard node={genealogy.animal} variant="current" relationship={labels.current} onSelectAnimal={onSelectAnimal} />
              </div>
            </div>
          </div>
        </div>
      </section>

      <section data-genealogy-level="descendants" data-genealogy-section="descendants" className="min-w-0 rounded-3xl border border-border bg-background p-5 sm:p-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-muted-foreground">{labels.descendants}</p>
            <span data-genealogy-descendant-count className="inline-flex shrink-0 items-center rounded-full bg-muted px-2.5 py-1 text-xs font-bold text-muted-foreground">
              {genealogy.descendants.length}
            </span>
          </div>
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-muted text-primary"><Users className="h-5 w-5" aria-hidden="true" /></span>
        </div>

        {genealogy.descendants.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-border bg-muted/20 p-5 text-sm text-muted-foreground">{labels.emptyDescendants}</div>
        ) : (
          <div className="mt-4 flex flex-wrap justify-center gap-3" role="group" aria-label={labels.descendants}>
            {genealogy.descendants.map((descendant) => (
              <div key={descendant.animalId} className="w-full max-w-sm sm:w-[calc(50%_-_0.375rem)] lg:w-[calc(33.333333%_-_0.5rem)]">
                <NodeCard node={descendant} variant="descendant" onSelectAnimal={onSelectAnimal} />
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
