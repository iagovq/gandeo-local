import type { CreateCuadernoActivityInput } from '@/lib/domain/operations/operations.types';

/** Shared by online actions and offline sync so both paths preserve the same fields. */
export function cuadernoActivityFromForm(farmId: string, formData: FormData): CreateCuadernoActivityInput {
  const text = (name: string) => String(formData.get(name) ?? '').trim() || undefined;
  const checked = (name: string) => ['on', 'true'].includes(String(formData.get(name) ?? ''));
  return {
    farmId, operationalUnitId: text('operationalUnitId') ?? '',
    activityType: text('activityType') ?? '', activityDate: text('activityDate') ?? '',
    pastureId: text('pastureId'), sectorId: text('sectorId'), lotId: text('lotId'), notes: text('notes'),
    incidentCategory: text('incidentCategory'), priority: text('priority'), dueDate: text('dueDate'),
    createTask: checked('createTask'), areaHectares: text('areaHectares'), isPartial: checked('isPartial'),
    cutNumber: text('cutNumber'), estimatedYieldKg: text('estimatedYieldKg'), actualYieldKg: text('actualYieldKg'),
    destination: text('destination'), weatherNotes: text('weatherNotes'), qualityNotes: text('qualityNotes'),
    evidenceDocumentIds: formData.getAll('evidenceDocumentId').map(String),
    evidenceFiles: formData.getAll('evidenceFiles').filter((value): value is File => value instanceof File && value.size > 0),
  };
}
