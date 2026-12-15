'use client';

import { useFormStatus } from 'react-dom';
import type { ButtonHTMLAttributes, ReactNode } from 'react';

type ActionSubmitButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  children: ReactNode;
  pendingLabel?: string;
};

export function ActionSubmitButton({
  children,
  pendingLabel = 'Guardando…',
  className = '',
  disabled,
  type = 'submit',
  ...props
}: ActionSubmitButtonProps) {
  const { pending } = useFormStatus();

  return (
    <button
      {...props}
      type={type}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      data-action-pending={pending ? 'true' : undefined}
      className={`${className} ${pending ? 'cursor-wait' : ''}`.trim()}
    >
      {pending ? pendingLabel : children}
    </button>
  );
}
