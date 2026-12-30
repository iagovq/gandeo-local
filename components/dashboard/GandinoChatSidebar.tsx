'use client';

import { MessageSquare, PanelLeftClose, SquarePen, Trash2, X } from 'lucide-react';
import type { GandinoConversationSummary } from '@/lib/domain/gandeo/chat-history.types';

function groupConversationsByRecency(
  conversations: GandinoConversationSummary[],
  isGl: boolean,
) {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const oneDay = 24 * 60 * 60 * 1000;
  const startOfYesterday = startOfToday - oneDay;
  const startOfLast7Days = startOfToday - 7 * oneDay;

  const groups: Array<{ label: string; items: GandinoConversationSummary[] }> = [
    { label: isGl ? 'Hoxe' : 'Hoy', items: [] },
    { label: isGl ? 'Onte' : 'Ayer', items: [] },
    { label: isGl ? 'Últimos 7 días' : 'Últimos 7 días', items: [] },
    { label: isGl ? 'Anteriores' : 'Anteriores', items: [] },
  ];

  for (const item of conversations) {
    const ts = new Date(item.updatedAt).getTime();
    if (ts >= startOfToday) groups[0].items.push(item);
    else if (ts >= startOfYesterday) groups[1].items.push(item);
    else if (ts >= startOfLast7Days) groups[2].items.push(item);
    else groups[3].items.push(item);
  }

  return groups.filter((group) => group.items.length > 0);
}

export function GandinoChatSidebar({
  conversations,
  activeConversationId,
  loading,
  isOpen,
  isGl,
  onNewChat,
  onSelectConversation,
  onDeleteConversation,
  onClose,
}: {
  conversations: GandinoConversationSummary[];
  activeConversationId: string | null;
  loading: boolean;
  isOpen: boolean;
  isGl: boolean;
  onNewChat: () => void;
  onSelectConversation: (conversationId: string) => void;
  onDeleteConversation: (conversationId: string) => void;
  onClose: () => void;
}) {
  const groups = groupConversationsByRecency(conversations, isGl);

  const sidebarContent = (
    <div className="flex h-full w-72 flex-col border-r border-border/80 bg-card/70 backdrop-blur-md">
      <div className="flex shrink-0 items-center justify-between gap-2 px-3 py-3">
        <button
          type="button"
          onClick={onNewChat}
          className="inline-flex min-h-10 flex-1 items-center gap-2 rounded-xl border border-border bg-background px-3 text-xs font-semibold text-foreground shadow-xs transition-colors hover:bg-muted"
        >
          <SquarePen className="h-4 w-4 text-primary" aria-hidden="true" />
          <span>{isGl ? 'Novo chat' : 'Nuevo chat'}</span>
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label={isGl ? 'Ocultar historial' : 'Ocultar historial'}
          title={isGl ? 'Ocultar historial' : 'Ocultar historial'}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <PanelLeftClose className="hidden h-4 w-4 md:block" aria-hidden="true" />
          <X className="h-4 w-4 md:hidden" aria-hidden="true" />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        {loading && conversations.length === 0 ? (
          <div className="space-y-2 px-2 pt-2">
            {[0, 1, 2].map((idx) => (
              <div key={idx} className="h-9 animate-pulse rounded-xl bg-muted/60" />
            ))}
          </div>
        ) : groups.length === 0 ? (
          <div className="px-3 py-6 text-center text-xs text-muted-foreground">
            <MessageSquare className="mx-auto mb-2 h-5 w-5 opacity-50" aria-hidden="true" />
            <p>{isGl ? 'Aquí aparecerán as túas conversas con Gandiño.' : 'Aquí aparecerán tus conversaciones con Gandiño.'}</p>
          </div>
        ) : (
          <div className="space-y-4">
            {groups.map((group) => (
              <div key={group.label}>
                <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/80">
                  {group.label}
                </p>
                <ul className="space-y-0.5">
                  {group.items.map((item) => {
                    const active = item.id === activeConversationId;
                    return (
                      <li key={item.id} className="group relative flex items-center">
                        <button
                          type="button"
                          onClick={() => onSelectConversation(item.id)}
                          title={item.title}
                          className={`flex min-h-9 w-full items-center gap-2 rounded-xl px-2.5 py-2 pr-9 text-left text-xs font-medium transition-colors ${
                            active
                              ? 'bg-primary/12 text-primary font-semibold'
                              : 'text-foreground/90 hover:bg-muted/80'
                          }`}
                        >
                          <span className="min-w-0 flex-1 truncate">{item.title}</span>
                        </button>
                        <button
                          type="button"
                          aria-label={isGl ? `Eliminar ${item.title}` : `Eliminar ${item.title}`}
                          title={isGl ? 'Eliminar conversa' : 'Eliminar conversación'}
                          onClick={(event) => {
                            event.stopPropagation();
                            onDeleteConversation(item.id);
                          }}
                          className="absolute right-1.5 grid h-7 w-7 place-items-center rounded-lg text-muted-foreground opacity-0 transition-opacity hover:bg-destructive/10 hover:text-destructive focus:opacity-100 group-hover:opacity-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop collapsible sidebar */}
      <aside
        aria-label={isGl ? 'Historial de chats' : 'Historial de chats'}
        className={`hidden shrink-0 overflow-hidden transition-[width] duration-200 md:block ${
          isOpen ? 'w-72' : 'w-0'
        }`}
      >
        {isOpen ? sidebarContent : null}
      </aside>

      {/* Mobile slide-over drawer */}
      {isOpen ? (
        <div className="fixed inset-0 z-[75] flex md:hidden" role="dialog" aria-modal="true" aria-label={isGl ? 'Historial de chats' : 'Historial de chats'}>
          <div className="relative z-10 h-full pt-[var(--dashboard-header-height)]">
            {sidebarContent}
          </div>
          <button
            type="button"
            aria-label={isGl ? 'Pechar historial' : 'Cerrar historial'}
            onClick={onClose}
            className="flex-1 bg-background/60 backdrop-blur-xs"
          />
        </div>
      ) : null}
    </>
  );
}
