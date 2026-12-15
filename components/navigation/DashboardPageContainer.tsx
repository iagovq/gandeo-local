import type { ReactNode } from 'react';

type DashboardPageContainerProps = {
  as?: 'main' | 'div';
  children: ReactNode;
  className?: string;
};

export function DashboardPageContainer({
  as: Component = 'main',
  children,
  className = '',
}: DashboardPageContainerProps) {
  return (
    <Component
      id={Component === 'main' ? 'main-content' : undefined}
      tabIndex={Component === 'main' ? -1 : undefined}
      className={`w-full px-4 sm:px-6 lg:px-8 2xl:px-10 ${className}`.trim()}
    >
      {children}
    </Component>
  );
}
