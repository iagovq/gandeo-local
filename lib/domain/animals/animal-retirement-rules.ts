import type { AnimalStatus, RetireAnimalReason } from './animal.types.ts';

export function getRetiredStatus(reason: RetireAnimalReason): AnimalStatus {
  if (reason === 'sold') {
    return 'sold';
  }

  if (reason === 'dead' || reason === 'slaughtered') {
    return 'dead';
  }

  if (reason === 'exported') {
    return 'exported';
  }

  return 'archived';
}
