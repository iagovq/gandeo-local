import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';

type ActionButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  pending?: boolean;
  icon?: ReactNode;
  variant?: 'primary' | 'secondary' | 'quiet' | 'danger';
};

const variantClasses = {
  primary: 'bg-primary text-primary-foreground shadow-sm hover:brightness-105',
  secondary: 'border border-border bg-card text-foreground hover:bg-muted',
  quiet: 'text-muted-foreground hover:bg-muted hover:text-foreground',
  danger: 'border border-danger/35 bg-danger-muted text-danger hover:brightness-95',
} as const;

export const ActionButton = forwardRef<HTMLButtonElement, ActionButtonProps>(function ActionButton(
  {
    pending = false,
    icon,
    variant = 'secondary',
    className = '',
    disabled,
    children,
    type = 'button',
    ...props
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      data-action-feedback={pending ? undefined : 'true'}
      data-haptic-pattern={variant === 'primary' ? 'primary' : undefined}
      data-action-pending={pending ? 'true' : undefined}
      data-action-pending-indicator="inline"
      aria-busy={pending || undefined}
      aria-disabled={pending || undefined}
      disabled={disabled || pending}
      className={`gandeo-touch-target inline-flex min-w-0 items-center justify-center gap-2 rounded-[var(--radius-control)] px-4 py-2.5 text-sm font-semibold transition-[background-color,border-color,box-shadow,transform] duration-150 active:scale-[0.98] disabled:cursor-wait disabled:opacity-65 motion-reduce:transform-none ${variantClasses[variant]} ${className}`}
      {...props}
    >
      {icon ? <span className="shrink-0" aria-hidden="true">{icon}</span> : null}
      <span className="min-w-0 truncate">{children}</span>
      {pending ? <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-current/25 border-t-current" aria-hidden="true" /> : null}
    </button>
  );
});
