'use client';

import type { FormEvent, FormHTMLAttributes, ReactNode } from 'react';
import { useRef, useState } from 'react';

import { useOfflineSync } from '@/components/offline/OfflineSyncProvider';
import { offlineFormPayload } from '@/lib/offline/form-payload';
import { isOfflineOperation, type OfflineOperation } from '@/lib/offline/offline-operation';

type OfflineActionFormProps = Omit<FormHTMLAttributes<HTMLFormElement>, 'action' | 'onSubmit'> & {
  action?: (formData: FormData) => void | Promise<void>;
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
  operation: OfflineOperation;
  farmId: string;
  onQueued?: () => void;
  children: ReactNode;
};


export function OfflineActionForm({
  action,
  operation,
  farmId,
  onQueued,
  onSubmit,
  children,
  ...props
}: OfflineActionFormProps) {
  const { isOnline, queueOfflineMutation } = useOfflineSync();
  const captureInProgress = useRef(false);
  const [queueError, setQueueError] = useState(false);
  const [queuedMutationId, setQueuedMutationId] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    if (captureInProgress.current || queuedMutationId) { event.preventDefault(); return; }
    if (isOnline) {
      onSubmit?.(event);
      return;
    }

    event.preventDefault();
    if (!isOfflineOperation(operation)) {
      setQueueError(true);
      return;
    }
    if (!event.currentTarget.checkValidity()) {
      event.currentTarget.reportValidity();
      return;
    }
    captureInProgress.current = true;
    setQueueError(false);
    setQueuedMutationId(null);
    const form = event.currentTarget;
    form.setAttribute('aria-busy', 'true');

    try {
      const formData = new FormData(form);
      const files = [...formData.entries()].flatMap(([field, value]) => typeof value !== 'string' && value.size > 0 ? [{ field, file: value }] : []);
      if (files.length > 3 || files.some(({ file }) => file.size > 10 * 1024 * 1024) || files.reduce((size, { file }) => size + file.size, 0) > 30 * 1024 * 1024) throw new Error('offline_evidence_too_large');
      const clientMutationId = await queueOfflineMutation({
        operation,
        farmId,
        payload: offlineFormPayload(formData),
        files,
      });
      setQueuedMutationId(clientMutationId);
      onQueued?.();
    } catch {
      setQueueError(true);
    } finally {
      captureInProgress.current = false;
      form.removeAttribute('aria-busy');
    }
  }

  return (
    <form {...props} action={action} onSubmit={handleSubmit}
      onInputCapture={event => { props.onInputCapture?.(event); setQueuedMutationId(null); }}
      onChangeCapture={event => { props.onChangeCapture?.(event); setQueuedMutationId(null); }}
      onReset={event => { props.onReset?.(event); setQueuedMutationId(null); }}
    >
      {children}
      {queueError ? (
        <p role="alert" className="rounded-xl border border-danger/25 bg-danger-muted px-3 py-2 text-sm text-danger">
          No se pudo guardar sin conexión. Comprueba el almacenamiento del navegador e inténtalo de nuevo.
        </p>
      ) : null}
      {queuedMutationId ? (
        <p role="status" className="rounded-xl border border-primary/25 bg-primary/10 px-3 py-2 text-sm text-primary">
          Guardado en este dispositivo. Queda pendiente de sincronizar cuando vuelva la conexión.
        </p>
      ) : null}
    </form>
  );
}
