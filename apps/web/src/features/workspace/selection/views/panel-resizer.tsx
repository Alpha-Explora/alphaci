'use client';

import { useRef } from 'react';

import {
  clampPanelWidth,
  PANEL_WIDTH,
  panelWidthForKey,
} from '../model/sidebar-panel';

export function PanelResizer({
  width,
  onResize,
}: Readonly<{ width: number; onResize: (width: number) => void }>) {
  const drag = useRef<{ x: number; width: number } | null>(null);

  function endDrag() {
    drag.current = null;
  }

  return (
    <div
      className="panel-resizer"
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize panel"
      aria-valuemin={PANEL_WIDTH.min}
      aria-valuemax={PANEL_WIDTH.max}
      aria-valuenow={width}
      tabIndex={0}
      title="Drag to resize, double-click to reset"
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { x: event.clientX, width };
      }}
      onPointerMove={(event) => {
        if (!drag.current) return;
        onResize(
          clampPanelWidth(drag.current.width + event.clientX - drag.current.x),
        );
      }}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onDoubleClick={() => onResize(PANEL_WIDTH.initial)}
      onKeyDown={(event) => {
        const next = panelWidthForKey(event.key, width);
        if (next === null) return;
        event.preventDefault();
        onResize(next);
      }}
    />
  );
}
