'use client';

import { useState } from 'react';
import { FileText } from 'lucide-react';
import {
  MonthlyReportPreviewModal,
  type MonthlyReportPreviewLabels,
} from '@/components/dashboard/MonthlyReportPreviewModal';
import { EconomyActionIcon } from '@/components/dashboard/EconomyActionIcon';

type MonthlyReportButtonVariant = 'icon' | 'compact';

export function MonthlyReportButton({
  farmId,
  reportMonth,
  reportYear,
  locale,
  label,
  modalLabels,
  variant = 'icon',
}: {
  farmId: string;
  reportMonth: number;
  reportYear: number;
  locale: string;
  label: string;
  modalLabels: MonthlyReportPreviewLabels;
  variant?: MonthlyReportButtonVariant;
}) {
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);

  const button =
    variant === 'compact' ? (
      <button
        onClick={() => setIsPreviewModalOpen(true)}
        type="button"
        data-analytics-event="monthly_report_preview_click"
        data-analytics-label="closing_panel"
        className="rounded-full border border-border bg-background px-4 py-2 text-sm font-bold text-primary hover:bg-muted"
      >
        {label}
      </button>
    ) : (
      <button
        onClick={() => setIsPreviewModalOpen(true)}
        type="button"
        data-analytics-event="monthly_report_preview_click"
        data-analytics-label="economy_panel"
        className="group/action-card flex h-40 w-full min-w-0 flex-col items-center justify-center gap-4 rounded-[1.5rem] border border-border bg-card p-5 text-center shadow-sm transition duration-200 hover:-translate-y-1 hover:border-primary/50 hover:bg-primary/5 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-primary sm:p-6"
      >
        <EconomyActionIcon large><FileText className="h-7 w-7" /></EconomyActionIcon>
        <span className="block max-w-full whitespace-normal break-words px-2 text-center text-base font-bold leading-5 text-foreground sm:text-lg">
          {label}
        </span>
      </button>
    );

  return (
    <>
      {button}

      {isPreviewModalOpen && (
        <MonthlyReportPreviewModal
          isOpen={isPreviewModalOpen}
          onClose={() => setIsPreviewModalOpen(false)}
          farmId={farmId}
          month={reportMonth}
          year={reportYear}
          locale={locale}
          labels={modalLabels}
        />
      )}
    </>
  );
}
