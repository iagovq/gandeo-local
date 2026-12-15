'use client';

import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { createFirstFarm } from '@/app/dashboard/actions';
import { Plus, X } from 'lucide-react';
import { FarmAccessManagementModal } from '@/components/dashboard/FarmAccessManagementModal';
import type {
  CurrentUserFarm,
  FarmInvitation,
  FarmMemberWithProfile,
} from '@/lib/domain/farms/farm.types';
import type { Locale } from '@/lib/i18n/config';
import type { Messages } from '@/lib/i18n/request';

type FarmWorkspaceSwitcherProps = {
  locale: Locale;
  currentFarm: CurrentUserFarm;
  labels: Messages['dashboard']['farmSwitcher'];
  fields: Messages['dashboard']['fields'];
  placeholders: Messages['dashboard']['placeholders'];
  memberMessage?: string;
  memberError?: string;
  members: FarmMemberWithProfile[];
  invitations: FarmInvitation[];
  canCreateFarm: boolean;
  canInviteMembers: boolean;
};

export function FarmWorkspaceSwitcher({
  locale,
  currentFarm,
  labels,
  fields,
  placeholders,
  memberMessage,
  memberError,
  members,
  invitations,
  canCreateFarm,
  canInviteMembers,
}: FarmWorkspaceSwitcherProps) {
  const [openModal, setOpenModal] = useState<'create' | 'members' | null>(null);

  return (
    <div className="gandeo-surface gandeo-copy-safe rounded-[1.75rem] p-4 md:p-5">
      <div className="mx-auto max-w-3xl text-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary/80">
            {labels.eyebrow}
          </p>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            {labels.description}
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap justify-center gap-3">
        {canCreateFarm ? (
          <button
            type="button"
            onClick={() => setOpenModal('create')}
            className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground shadow-sm transition hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-ring"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{labels.createAction}</span>
          </button>
        ) : null}

        <FarmAccessManagementModal
          locale={locale}
          farm={currentFarm}
          labels={labels}
          members={members}
          invitations={invitations}
          canInviteMembers={canInviteMembers}
          memberMessage={memberMessage}
          memberError={memberError}
        />
      </div>

      {openModal === 'create' && canCreateFarm ? (
        <Modal title={labels.createTitle} closeLabel={labels.close} onClose={() => setOpenModal(null)}>
          <p className="text-sm leading-6 text-muted-foreground">
            {labels.createText}
          </p>
            <form action={createFirstFarm} className="mt-4 grid gap-3 md:grid-cols-2">
              <input type="hidden" name="locale" value={locale} />
              <label className="block md:col-span-2">
                <span className="mb-2 block text-sm font-medium text-foreground">
                  {fields.name}
                </span>
                <input
                  required
                  name="name"
                  placeholder={placeholders.name}
                  className="h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground/65 focus:border-primary focus:ring-2 focus:ring-ring/25"
                />
              </label>

            <label className="block">
              <span className="mb-2 block text-sm font-medium text-foreground">
                {fields.province}
              </span>
              <input
                name="province"
                placeholder={placeholders.province}
                className="h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground/65 focus:border-primary focus:ring-2 focus:ring-ring/25"
              />
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-medium text-foreground">
                {fields.municipality}
              </span>
              <input
                name="municipality"
                placeholder={placeholders.municipality}
                className="h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground/65 focus:border-primary focus:ring-2 focus:ring-ring/25"
              />
            </label>

            <label className="block md:col-span-2">
              <span className="mb-2 block text-sm font-medium text-foreground">
                {fields.rega}
              </span>
              <input
                required
                name="rega"
                placeholder={placeholders.rega}
                className="h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground/65 focus:border-primary focus:ring-2 focus:ring-ring/25"
              />
            </label>

            <button className="h-11 w-fit rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-ring md:col-span-2">
              {labels.createButton}
            </button>
          </form>
        </Modal>
      ) : null}

    </div>
  );
}

function Modal({
  title,
  closeLabel,
  children,
  onClose,
  size = 'normal',
}: {
  title: string;
  closeLabel: string;
  children: ReactNode;
  onClose: () => void;
  size?: 'normal' | 'wide';
}) {
  const sizeClass = size === 'wide' ? 'max-w-4xl' : 'max-w-2xl';

  useEffect(() => {
    if (typeof document === 'undefined') {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  if (typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[120] h-[100dvh] overflow-y-auto bg-background/70 px-4 py-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="farm-workspace-modal-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className={`gandeo-surface mx-auto w-full ${sizeClass} rounded-[1.75rem] p-5 shadow-2xl shadow-primary/15 dark:shadow-none md:p-6`}>
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 id="farm-workspace-modal-title" className="text-xl font-bold tracking-tight text-foreground">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            className="gandeo-touch-target group flex h-11 w-11 items-center justify-center rounded-full bg-muted/50 text-muted-foreground transition-all hover:bg-danger-muted hover:text-danger focus:outline-none focus:ring-2 focus:ring-ring"
          >
            <X className="h-4 w-4 transition-transform group-hover:rotate-90 group-hover:scale-110" aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
