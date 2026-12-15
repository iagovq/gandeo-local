export function getDocumentBoardPath(locale: 'es' | 'gl', farmId: string) {
  return `/${locale}/dashboard?farm=${encodeURIComponent(farmId)}`;
}

export function getDocumentToolsPath(locale: 'es' | 'gl', farmId: string) {
  return `/${locale}/dashboard/tools?farm=${encodeURIComponent(farmId)}#documents`;
}

export function getDocumentDetailPath(
  locale: 'es' | 'gl',
  documentId: string,
  farmId: string,
  returnTo?: string,
) {
  const path = `/${locale}/dashboard/documents/${encodeURIComponent(documentId)}?farm=${encodeURIComponent(farmId)}`;

  return returnTo ? `${path}&returnTo=${encodeURIComponent(returnTo)}` : path;
}
