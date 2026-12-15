export function normalizeLotAnimalIds(value: FormDataEntryValue | null) {
  if (typeof value !== 'string') {
    return [];
  }

  return Array.from(
    new Set(
      value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  );
}

export type LotAssignmentOperation = 'add' | 'move';

export function getLotMembershipChangesForOperation(input: {
  operation: LotAssignmentOperation;
  activeLotIds: string[];
  targetLotId: string;
}) {
  const activeLotIds = Array.from(new Set(input.activeLotIds.map((lotId) => lotId.trim()).filter(Boolean)));
  const targetLotId = input.targetLotId.trim();

  if (!targetLotId) {
    return { lotIdsToClose: [], lotIdsToCreate: [] };
  }

  return {
    lotIdsToClose: input.operation === 'move'
      ? activeLotIds.filter((lotId) => lotId !== targetLotId)
      : [],
    lotIdsToCreate: activeLotIds.includes(targetLotId) ? [] : [targetLotId],
  };
}
