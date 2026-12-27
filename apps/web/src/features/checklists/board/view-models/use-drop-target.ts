'use client';

import { useState, type DragEvent } from 'react';

export interface DropTargetProps {
  'data-over': true | undefined;
  onDragOver: (event: DragEvent) => void;
  onDragLeave: (event: DragEvent) => void;
  onDrop: (event: DragEvent) => void;
}

export function useDropTarget(
  accepts: boolean,
  dragged: object | null,
  onDropped: () => void,
): DropTargetProps {
  const [over, setOver] = useState<object | null>(null);
  return {
    'data-over': (accepts && over !== null && over === dragged) || undefined,
    onDragOver: (event) => {
      if (!accepts) return;
      event.preventDefault();
      setOver(dragged);
    },
    onDragLeave: (event) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null))
        setOver(null);
    },
    onDrop: (event) => {
      event.preventDefault();
      setOver(null);
      if (accepts) onDropped();
    },
  };
}
