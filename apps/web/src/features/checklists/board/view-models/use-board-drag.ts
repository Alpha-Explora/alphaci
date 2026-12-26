'use client';

import { useEffect, useRef, useState, type DragEvent } from 'react';

import type { BoardCard } from '../../model/board-rules';

export interface HeldCard {
  card: BoardCard;
  left: number;
  top: number;
  width: number;
  height: number;
  grabX: number;
  grabY: number;
}

export interface BoardDrag {
  held: HeldCard | null;
  landedId: string | null;
  start: (card: BoardCard, event: DragEvent<HTMLElement>) => void;
  land: () => void;
  end: () => void;
}

const BLANK_IMAGE =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

export function useBoardDrag(): BoardDrag {
  const [held, setHeld] = useState<HeldCard | null>(null);
  const [landedId, setLandedId] = useState<string | null>(null);
  const blank = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    blank.current = new Image();
    blank.current.src = BLANK_IMAGE;
  }, []);

  return {
    held,
    landedId,
    start: (card, event) => {
      const box = event.currentTarget.getBoundingClientRect();
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', card.title);
      if (blank.current) event.dataTransfer.setDragImage(blank.current, 0, 0);
      setLandedId(null);
      setHeld({
        card,
        left: box.left,
        top: box.top,
        width: box.width,
        height: box.height,
        grabX: event.clientX - box.left,
        grabY: event.clientY - box.top,
      });
    },
    land: () => {
      setLandedId(held?.card.id ?? null);
      setHeld(null);
    },
    end: () => setHeld(null),
  };
}
