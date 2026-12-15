import { Bot, CircleDollarSign, Home, LayoutGrid, LoaderCircle, Wrench } from 'lucide-react';
import { GandeoLogo } from '@/components/brand/GandeoLogo';
import { DashboardPageContainer } from '@/components/navigation/DashboardPageContainer';

const loadingNavItems = [
  { label: 'Resumen', Icon: Home },
  { label: 'Animales', Icon: LayoutGrid },
  { label: 'Economía', Icon: CircleDollarSign },
  { label: 'Herramientas', Icon: Wrench },
];

export default function DashboardLoading() {
  return (
    <main
      className="min-h-screen bg-background pb-28 text-foreground"
      aria-busy="true"
      aria-live="polite"
      aria-label="Cargando panel de Gandeo"
    >
      <div className="dashboard-route-progress pointer-events-none fixed inset-x-0 top-0 z-[100] h-0.5 overflow-hidden bg-primary/15" aria-hidden="true">
        <div className="h-full w-2/5 rounded-full bg-primary" />
      </div>

      <header className="gandeo-dashboard-chrome gandeo-dashboard-chrome--top fixed inset-x-0 top-0 z-[60] border-b border-border/70 bg-background/90 backdrop-blur-xl" data-dashboard-fixed-chrome>
        <DashboardPageContainer as="div" className="flex items-center justify-between gap-3 py-3 sm:py-4">
          <GandeoLogo className="[&>span]:hidden min-[480px]:[&>span]:inline" />
          <div className="flex items-center gap-1.5 sm:gap-2 md:gap-3" aria-hidden="true">
            <div className="hidden h-11 w-52 animate-pulse rounded-full bg-muted md:block" />
            <div className="h-11 w-11 animate-pulse rounded-full bg-muted" />
            <div className="h-11 w-28 animate-pulse rounded-full bg-muted" />
          </div>
        </DashboardPageContainer>
      </header>
      <div data-dashboard-header-spacer aria-hidden="true" className="h-[var(--dashboard-header-height)]" />

      <DashboardPageContainer className="py-8">
        <section className="gandeo-surface overflow-hidden p-5 md:p-8" aria-label="Cargando contenido">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 flex-1 space-y-3">
              <div className="h-3 w-24 animate-pulse rounded-full bg-muted" />
              <div className="h-9 w-64 max-w-full animate-pulse rounded-xl bg-muted" />
              <div className="h-4 w-[34rem] max-w-full animate-pulse rounded-full bg-muted/70" />
            </div>
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border bg-muted/60 text-primary">
              <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden="true" />
            </div>
          </div>

          <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {loadingNavItems.map(({ label }) => (
              <div key={label} className="dashboard-loading-card h-28 rounded-2xl border border-border bg-card" aria-hidden="true" />
            ))}
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <div className="dashboard-loading-card h-56 rounded-2xl border border-border bg-card" aria-hidden="true" />
            <div className="dashboard-loading-card h-56 rounded-2xl border border-border bg-card" aria-hidden="true" />
          </div>
        </section>
      </DashboardPageContainer>

      <div className="gandeo-dashboard-chrome gandeo-dashboard-chrome--bottom gandeo-dock fixed inset-x-0 bottom-[var(--dashboard-dock-bottom)] z-[60] flex w-full justify-center px-3 sm:px-4 md:px-6" data-dashboard-fixed-chrome>
        <div className="flex min-w-0 items-center justify-center gap-2">
          <nav
            aria-label="Navegación principal"
            className="grid grid-cols-4 min-w-0 items-center justify-items-stretch gap-1 h-16 rounded-[2rem] border border-border/70 bg-card/92 px-2 py-1 shadow-[0_8px_30px_rgb(0,0,0,0.16)] backdrop-blur-3xl saturate-150 w-[calc(100vw-6rem)] max-w-[30rem] md:h-auto md:w-[min(calc(100vw-3rem),39rem)] md:max-w-[39rem] md:gap-2 md:px-3 md:py-2"
          >
            {loadingNavItems.map(({ label, Icon }) => (
              <div key={label} className="flex h-12 w-full min-w-0 items-center justify-center gap-2 rounded-full text-muted-foreground">
                <Icon className="h-[22px] w-[22px] shrink-0 md:h-5 md:w-5" aria-hidden="true" />
                <span className="hidden md:inline truncate text-sm font-semibold">{label}</span>
              </div>
            ))}
          </nav>
          <div
            aria-hidden="true"
            className="grid h-16 w-16 shrink-0 place-items-center rounded-full border border-border/70 bg-card/92 text-primary shadow-[0_8px_30px_rgb(0,0,0,0.16)] backdrop-blur-3xl md:hidden"
          >
            <Bot className="h-6 w-6" aria-hidden="true" />
          </div>
        </div>
      </div>
    </main>
  );
}
