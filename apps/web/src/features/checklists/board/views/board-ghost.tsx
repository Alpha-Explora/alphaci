'use client';

import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

import type { BoardColumn } from '../../model/board-rules';
import type { HeldCard } from '../view-models/use-board-drag';
import { CardFoot, CardTitle } from './board-card';

export function BoardGhost({
  held,
  columns,
  feature = true,
}: Readonly<{
  held: HeldCard | null;
  columns: readonly BoardColumn[];
  feature?: boolean;
}>) {
  const ghost = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!held) return;
    let frame = 0;
    function follow({ clientX, clientY }: DragEvent) {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!ghost.current || !held) return;
        ghost.current.style.translate = `${String(clientX - held.grabX)}px ${String(clientY - held.grabY)}px`;
      });
    }
    document.addEventListener('dragover', follow);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('dragover', follow);
    };
  }, [held]);

  if (!held) return null;
  const { card, left, top, width } = held;
  const stage = columns.find(({ id }) => id === card.columnId)?.stage ?? 'todo';
  return createPortal(
    <div
      ref={ghost}
      className="board-ghost"
      style={{ width, translate: `${String(left)}px ${String(top)}px` }}
      aria-hidden="true"
    >
      <div className="board-card" data-stage={stage}>
        <span className="board-card__title board-title">
          <CardTitle card={card} stage={stage} />
        </span>
        <CardFoot card={card} stage={stage} feature={feature} />
      </div>
    </div>,
    document.body,
  );
}
