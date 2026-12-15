export function PageTransition({ children }: { children: React.ReactNode }) {
  return <div className="dashboard-page-enter gandeo-motion-page min-w-0 max-w-full overflow-x-clip">{children}</div>;
}
