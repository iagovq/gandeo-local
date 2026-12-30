'use client';

import { useRouter } from 'next/navigation';
import { GandeoBotWidget, type GandeoBotWidgetProps } from '@/components/dashboard/GandeoBotWidget';
import { persistDashboardInterfaceModeInstant } from '@/components/dashboard/InterfaceModeToggle';
import type { Locale } from '@/lib/i18n/config';
import { localizePath } from '@/lib/i18n/navigation';

export function GandinoWorkspace({
  farmId,
  farmName,
  farmType,
  farmLocation,
  locale,
  labels,
}: {
  farmId: string;
  farmName: string;
  farmType?: 'beef_cattle' | 'dairy_cattle' | null;
  farmLocation?: string;
  locale: Locale;
  labels: GandeoBotWidgetProps['labels'];
}) {
  const router = useRouter();

  function handleSwitchToAdvanced() {
    persistDashboardInterfaceModeInstant('advanced');
    const params = new URLSearchParams({ farm: farmId, mode: 'advanced' });
    router.push(`${localizePath(locale, '/dashboard')}?${params.toString()}`);
  }

  return (
    <GandeoBotWidget
      variant="workspace"
      farmId={farmId}
      farmName={farmName}
      farmType={farmType}
      farmLocation={farmLocation}
      locale={locale}
      labels={labels}
      onSwitchToAdvanced={handleSwitchToAdvanced}
    />
  );
}
