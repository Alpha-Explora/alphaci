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
  onDropped: () => void,
): DropTargetProps {
  const [over, setOver] = useState(false);
  return {
    'data-over': (accepts && over) || undefined,
    onDragOver: (event) => {
      if (!accepts) return;
      event.preventDefault();
      setOver(true);
    },
    onDragLeave: (event) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null))
        setOver(false);
    },
    onDrop: (event) => {
      event.preventDefault();
      setOver(false);
      if (accepts) onDropped();
    },
  };
}
