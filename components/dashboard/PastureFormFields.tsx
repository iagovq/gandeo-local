import { getTodayInputValue } from '@/lib/i18n/date';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import type { Messages } from '@/lib/i18n/request';

export type PastureLabels = Messages['dashboard']['pastures'];

export const pastureFieldClass = 'h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-ring/25';
export const pastureTextareaClass = 'w-full rounded-2xl border border-border bg-background px-3 py-3 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-ring/25';

export function PastureField({ label, children, wide = false }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <label className={wide ? 'block sm:col-span-2' : 'block'}>
      <span className="mb-2 block text-sm font-medium text-foreground">{label}</span>
      {children}
    </label>
  );
}

export function PastureOperationalFields({ labels }: { labels: PastureLabels }) {
  return (
    <>
      <div className="grid gap-4 sm:col-span-2 sm:grid-cols-2">
        <PastureField label={labels.fencingStatus}>
          <SearchableSelect name="fencingStatus" defaultValue="unknown" className={pastureFieldClass}>
            {Object.entries(labels.fencingLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </SearchableSelect>
        </PastureField>
        <PastureField label={labels.pastureStatus}>
          <SearchableSelect name="pastureStatus" defaultValue="unknown" className={pastureFieldClass}>
            {Object.entries(labels.pastureStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </SearchableSelect>
        </PastureField>
      </div>
      <PastureField label={labels.accessNotes} wide><textarea name="accessNotes" rows={2} className={pastureTextareaClass} /></PastureField>
      <PastureField label={labels.waterNotes} wide><textarea name="waterNotes" rows={2} className={pastureTextareaClass} /></PastureField>
      <PastureField label={labels.notes} wide><textarea name="notes" rows={3} className={pastureTextareaClass} /></PastureField>
      <PastureField label={labels.lastReviewedAt} wide><input type="date" name="lastReviewedAt" defaultValue={getTodayInputValue()} className={pastureFieldClass} /></PastureField>
    </>
  );
}
