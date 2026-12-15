'use client';

import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cancelFarmInvitationAction, inviteFarmMemberAction, removeFarmMemberAction, resendFarmInvitationAction, updateFarmMemberRoleAction } from '@/app/dashboard/actions';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import type { CurrentUserFarm, FarmInvitation, FarmMemberWithProfile } from '@/lib/domain/farms/farm.types';
import type { Locale } from '@/lib/i18n/config';
import type { Messages } from '@/lib/i18n/request';
import { RefreshCw, Trash2, UsersRound, X } from 'lucide-react';

type FarmAccessManagementModalProps = {
  locale: Locale;
  farm: CurrentUserFarm;
  labels: Messages['dashboard']['farmSwitcher'];
  members: FarmMemberWithProfile[];
  invitations: FarmInvitation[];
  canInviteMembers: boolean;
  memberMessage?: string;
  memberError?: string;
  triggerLabel?: string;
  className?: string;
};

export function FarmAccessManagementModal({
  locale,
  farm,
  labels,
  members,
  invitations,
  canInviteMembers,
  memberMessage,
  memberError,
  triggerLabel = labels.membersTitle,
  className,
}: FarmAccessManagementModalProps) {
  const [open, setOpen] = useState(Boolean(memberMessage || memberError));
  const canManageMembers = canInviteMembers && (farm.role === 'owner' || farm.role === 'admin');
  const pendingInvitations = invitations.filter((invitation) => invitation.status === 'pending');

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={className ?? 'gandeo-touch-target inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm font-bold text-foreground shadow-sm transition hover:bg-muted focus:outline-none focus:ring-2 focus:ring-ring'}
      >
        <UsersRound className="h-4 w-4 text-primary" aria-hidden="true" />
        <span>{triggerLabel}</span>
      </button>

      {open ? (
        <Modal title={`${labels.membersTitle} · ${farm.name}`} closeLabel={labels.close} onClose={() => setOpen(false)} size="wide">
          <p className="gandeo-copy-safe text-sm leading-6 text-muted-foreground">
            {canManageMembers ? labels.membersText : labels.membersReadOnlyText}
          </p>

          {memberMessage ? (
            <p className="mt-4 rounded-2xl border border-accent/30 bg-success-muted px-4 py-3 text-sm font-medium text-primary" role="status">
              {labels.messages[memberMessage as keyof typeof labels.messages] ?? labels.messages.memberSaved}
            </p>
          ) : null}

          {memberError ? (
            <p className="mt-4 rounded-2xl border border-danger/30 bg-danger-muted px-4 py-3 text-sm font-medium text-danger" role="alert">
              {labels.errors[memberError as keyof typeof labels.errors] ?? labels.errors.memberSaveError}
            </p>
          ) : null}

          {canManageMembers ? (
            <form action={inviteFarmMemberAction} className="gandeo-control-surface mt-4 grid gap-3 rounded-2xl border border-border bg-background p-3 md:grid-cols-[1fr_0.42fr_auto]">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="farmId" value={farm.id} />
              <label className="block">
                <span className="mb-2 block text-sm font-medium text-foreground">{labels.email}</span>
                <input
                  required
                  type="email"
                  name="email"
                  placeholder={labels.emailPlaceholder}
                  className="h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground/65 focus:border-primary focus:ring-2 focus:ring-ring/25"
                />
              </label>
              <label className="block">
                <span className="mb-2 block text-sm font-medium text-foreground">{labels.role}</span>
                <SearchableSelect
                  name="role"
                  defaultValue="member"
                  className="h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm font-semibold text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25"
                >
                  <option value="admin">{labels.roleLabels.admin}</option>
                  <option value="member">{labels.roleLabels.member}</option>
                  <option value="viewer">{labels.roleLabels.viewer}</option>
                </SearchableSelect>
              </label>
              <button type="submit" data-action-feedback-label={labels.inviteButton} className="min-h-11 self-end rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-ring">
                {labels.inviteButton}
              </button>
            </form>
          ) : null}

          <div className="gandeo-surface mt-5 overflow-hidden rounded-2xl border border-border">
            <div className="hidden grid-cols-[minmax(0,1fr)_minmax(12rem,0.8fr)_minmax(10rem,auto)] gap-3 bg-muted px-4 py-3 text-xs font-bold uppercase tracking-wide text-muted-foreground md:grid">
              <span>{labels.user}</span>
              <span>{labels.role}</span>
              <span>{labels.actions}</span>
            </div>
            <div className="divide-y divide-border">
              {members.map((member) => {
                const roleFormId = `member-role-${member.id}`;

                return (
                <div key={member.id} className="gandeo-copy-safe grid gap-3 px-3 py-3 md:grid-cols-[minmax(0,1fr)_minmax(12rem,0.8fr)_minmax(10rem,auto)] md:items-center md:gap-3 md:px-4">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-foreground">
                      {member.fullName || member.email || labels.unknownUser}
                    </p>
                    <p className="truncate text-sm text-muted-foreground">
                      {member.email || member.userId.slice(0, 8)}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <span className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-muted-foreground md:hidden">{labels.role}</span>
                    {canManageMembers && member.role !== 'owner' ? (
                        <form id={roleFormId} action={updateFarmMemberRoleAction} className="min-w-0">
                          <input type="hidden" name="locale" value={locale} />
                          <input type="hidden" name="farmId" value={farm.id} />
                          <input type="hidden" name="memberId" value={member.id} />
                          <SearchableSelect name="role" defaultValue={member.role} className="h-9 w-full min-w-0 rounded-xl border border-border bg-background px-2.5 text-xs font-semibold text-foreground sm:px-3 sm:text-sm">
                            <option value="admin">{labels.roleLabels.admin}</option>
                            <option value="member">{labels.roleLabels.member}</option>
                            <option value="viewer">{labels.roleLabels.viewer}</option>
                          </SearchableSelect>
                        </form>
                      ) : (
                        <span className="inline-flex rounded-full bg-muted px-3 py-1 text-sm font-semibold text-muted-foreground">
                          {labels.roleLabels[member.role]}
                        </span>
                      )}
                  </div>
                  <div className="min-w-0">
                    {canManageMembers && member.role !== 'owner' ? (
                      <>
                        <span className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-muted-foreground md:hidden">{labels.actions}</span>
                        <div className="flex min-w-0 flex-wrap items-center gap-2 md:flex-nowrap md:justify-end">
                          <button type="submit" form={roleFormId} data-action-feedback-label={labels.saveRole} className="gandeo-touch-target min-h-9 min-w-0 flex-1 whitespace-nowrap rounded-full border border-border px-3 text-xs font-semibold text-primary hover:bg-muted sm:flex-none sm:text-sm">
                            {labels.saveRole}
                          </button>
                          <form action={removeFarmMemberAction} className="shrink-0">
                          <input type="hidden" name="locale" value={locale} />
                          <input type="hidden" name="farmId" value={farm.id} />
                          <input type="hidden" name="memberId" value={member.id} />
                            <button type="submit" data-action-feedback-label={labels.removeAccess} aria-label={`${labels.removeAccess}: ${member.email || member.userId}`} title={labels.removeAccess} className="gandeo-touch-target grid h-9 w-9 min-h-11 min-w-11 shrink-0 place-items-center rounded-full border border-danger/30 text-danger hover:bg-danger-muted sm:min-h-9 sm:min-w-9">
                              <Trash2 className="mx-auto h-4 w-4" aria-hidden="true" />
                            </button>
                          </form>
                        </div>
                      </>
                    ) : null}
                  </div>
                </div>
                );
              })}
            </div>
          </div>

          {canManageMembers && pendingInvitations.length > 0 ? (
            <div className="gandeo-control-surface mt-5 rounded-2xl border border-border bg-muted p-4">
              <p className="text-sm font-bold text-foreground">{labels.pendingInvitations}</p>
              <div className="mt-3 grid gap-2">
                {pendingInvitations.map((invitation) => {
                  const expiresAt = new Date(invitation.expiresAt);
                  const isExpired = expiresAt <= new Date();
                  const expiryLabel = isExpired
                    ? labels.invitationExpired
                    : labels.invitationExpires.replace('{date}', new Intl.DateTimeFormat(locale === 'gl' ? 'gl-ES' : 'es-ES', { dateStyle: 'medium' }).format(expiresAt));

                  return (
                    <div key={invitation.id} className="gandeo-surface flex min-w-0 flex-col gap-2 rounded-xl bg-card px-3 py-2.5 text-sm">
                      <span className="min-w-0 truncate font-semibold text-foreground">{invitation.email}</span>
                      <div className="flex min-w-0 flex-nowrap items-center justify-end gap-1.5 text-muted-foreground">
                        <span className="shrink-0 rounded-full bg-muted px-2 py-1 text-xs font-semibold">{labels.roleLabels[invitation.role]}</span>
                        <span title={expiryLabel} className={`${isExpired ? 'font-semibold text-danger' : ''} min-w-0 flex-1 truncate text-right text-xs`}>
                          {expiryLabel}
                        </span>
                        <form action={resendFarmInvitationAction} className="shrink-0">
                          <input type="hidden" name="locale" value={locale} />
                          <input type="hidden" name="farmId" value={farm.id} />
                          <input type="hidden" name="invitationId" value={invitation.id} />
                          <button type="submit" data-action-feedback-label={labels.resendInvitation} aria-label={labels.resendInvitation} title={labels.resendInvitation} className="gandeo-touch-target grid h-9 w-9 min-h-11 min-w-11 shrink-0 place-items-center rounded-full border border-border text-primary hover:bg-muted sm:min-h-9 sm:min-w-9">
                            <RefreshCw className="mx-auto h-4 w-4" aria-hidden="true" />
                          </button>
                        </form>
                        <form action={cancelFarmInvitationAction} className="shrink-0">
                          <input type="hidden" name="locale" value={locale} />
                          <input type="hidden" name="farmId" value={farm.id} />
                          <input type="hidden" name="invitationId" value={invitation.id} />
                          <button type="submit" data-action-feedback-label={labels.removeAccess} aria-label={`${labels.removeAccess}: ${invitation.email}`} title={labels.removeAccess} className="gandeo-touch-target grid h-9 w-9 min-h-11 min-w-11 shrink-0 place-items-center rounded-full border border-danger/30 text-danger hover:bg-danger-muted sm:min-h-9 sm:min-w-9">
                            <Trash2 className="mx-auto h-4 w-4" aria-hidden="true" />
                          </button>
                        </form>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </Modal>
      ) : null}
    </>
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
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[120] h-[100dvh] overflow-y-auto bg-background/70 px-3 py-4 backdrop-blur-sm sm:px-4 sm:py-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="farm-access-modal-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className={`gandeo-surface gandeo-safe-bottom mx-auto w-full ${sizeClass} rounded-[1.75rem] border border-border bg-card p-4 shadow-2xl shadow-primary/15 dark:shadow-none sm:p-6`}>
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 id="farm-access-modal-title" className="gandeo-copy-safe text-xl font-bold tracking-tight text-foreground">{title}</h2>
          <button type="button" onClick={onClose} aria-label={closeLabel} className="gandeo-touch-target group grid min-h-11 min-w-11 shrink-0 place-items-center rounded-full bg-muted/50 text-muted-foreground transition-all hover:bg-danger-muted hover:text-danger focus:outline-none focus:ring-2 focus:ring-ring sm:min-h-9 sm:min-w-9">
            <X className="h-4 w-4 transition-transform group-hover:rotate-90 group-hover:scale-110" aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
