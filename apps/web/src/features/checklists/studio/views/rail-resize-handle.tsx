'use client';

import type { RailWidthViewModel } from '../view-models/use-rail-width';

export function RailResizeHandle({
  vm,
  label,
}: Readonly<{ vm: RailWidthViewModel; label: string }>) {
  return (
    <div
      className="qa-rail__resize"
      role="separator"
      aria-orientation="vertical"
      aria-label={`Resize ${label}`}
      title="Drag to resize · double-click to reset"
      tabIndex={0}
      data-active={String(vm.resizing)}
      {...vm.handle}
    />
  );
}
