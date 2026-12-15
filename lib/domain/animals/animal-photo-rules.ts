export const animalPhotoMaxBytes = 10 * 1024 * 1024;

export const animalPhotoAllowedMimeTypes = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
] as const;

export const animalPhotoAcceptAttribute = [
  ...animalPhotoAllowedMimeTypes,
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.heic',
  '.heif',
].join(',');

export function isAllowedAnimalPhotoMimeType(mimeType: string) {
  return animalPhotoAllowedMimeTypes.includes(
    mimeType as (typeof animalPhotoAllowedMimeTypes)[number],
  );
}

export function sanitizeAnimalPhotoFilename(filename: string) {
  return (
    filename
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9._-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .toLowerCase()
      .slice(0, 120) || 'animal-photo'
  );
}

export function getAnimalPhotoStoragePath(input: {
  farmId: string;
  animalId: string;
  filename: string;
  timestamp?: number;
}) {
  return [
    'farms',
    input.farmId,
    'animals',
    input.animalId,
    'photos',
    `${input.timestamp ?? Date.now()}-${sanitizeAnimalPhotoFilename(input.filename)}`,
  ].join('/');
}
