export const SIDEBAR_PINNED_KEY = 'alphaci.sidebar.pinned';
export const SIDEBAR_WIDTH_KEY = 'alphaci.sidebar.width';

export const DOCKED_PANEL_QUERY = '(min-width: 1024px)';

export const PANEL_WIDTH = { min: 140, max: 280, initial: 148, step: 10 };

export function sidebarPinnedFrom(stored: string | null): boolean {
  return stored !== '0';
}

export function storedSidebarPinned(pinned: boolean): '1' | '0' {
  return pinned ? '1' : '0';
}

export function clampPanelWidth(width: number): number {
  return Math.round(
    Math.min(PANEL_WIDTH.max, Math.max(PANEL_WIDTH.min, width)),
  );
}

export function panelWidthFrom(stored: string | null): number {
  const width = Number.parseFloat(stored ?? '');
  return Number.isFinite(width) ? clampPanelWidth(width) : PANEL_WIDTH.initial;
}

export function panelWidthForKey(key: string, width: number): number | null {
  switch (key) {
    case 'ArrowLeft':
      return clampPanelWidth(width - PANEL_WIDTH.step);
    case 'ArrowRight':
      return clampPanelWidth(width + PANEL_WIDTH.step);
    case 'Home':
      return PANEL_WIDTH.min;
    case 'End':
      return PANEL_WIDTH.max;
    default:
      return null;
  }
}

export function isPanelShortcut(event: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}): boolean {
  if (event.altKey || event.shiftKey) return false;
  return (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'b';
}
