export type DashboardTourTarget = 'home' | 'animals' | 'economy' | 'tools' | 'gandino';
type Rect = { left: number; top: number; width: number; height: number };
type Viewport = { width: number; height: number; bottomClearance?: number };
type PanelSize = { width?: number; height?: number };

export function getSpotlightLayout(target: Rect | null, viewport: Viewport, panelSize: PanelSize = {}) {
  const isMobile = viewport.width < 640;
  const horizontalMargin = 16;
  const verticalMargin = isMobile ? 12 : 16;
  const bottomClearance = viewport.bottomClearance ?? 0;
  const availableBottom = Math.max(verticalMargin, viewport.height - bottomClearance);
  const maxPanelHeight = Math.max(0, availableBottom - verticalMargin);
  const requestedHeight = panelSize.height && panelSize.height > 0
    ? panelSize.height
    : isMobile ? 420 : 330;
  const panelHeight = Math.min(requestedHeight, maxPanelHeight);
  const panelTop = Math.max(
    verticalMargin,
    Math.min(availableBottom - panelHeight, (availableBottom - panelHeight) / 2),
  );
  const panelWidth = Math.min(480, viewport.width - horizontalMargin * 2);
  const panelLeft = (viewport.width - panelWidth) / 2;
  if (!target?.width || !target.height) {
    return {
      fallback: true,
      cutout: { left: 0, top: 0, right: 0, bottom: 0 },
      panel: { left: panelLeft, top: panelTop, right: panelLeft + panelWidth, bottom: panelTop + panelHeight, maxHeight: maxPanelHeight },
      placement: 'center' as const,
    };
  }
  const padding = 8;
  const cutout = { left: Math.max(0, target.left - padding), top: Math.max(0, target.top - padding), right: Math.min(viewport.width, target.left + target.width + padding), bottom: Math.min(viewport.height, target.top + target.height + padding) };
  return {
    fallback: false,
    cutout,
    panel: { left: panelLeft, top: panelTop, right: panelLeft + panelWidth, bottom: panelTop + panelHeight, maxHeight: maxPanelHeight },
    placement: 'center' as const,
  };
}
