'use client';

import { useState } from 'react';

import {
  canDrop,
  type BoardCard,
  type BoardColumn,
  type ProjectBoard,
} from '../../model/board-rules';
import type { FoldedColumns } from '../view-models/use-board-layout';
import { useDropTarget } from '../view-models/use-drop-target';
import type { ProjectBoardViewModel } from '../view-models/use-project-board-view-model';
import { BoardCardItem } from './board-card';
import { FoldIcon, PlusIcon } from './board-icons';

export interface BoardDrag {
  card: BoardCard | null;
  set: (card: BoardCard | null) => void;
}

export function useBoardDrag(): BoardDrag {
  const [card, set] = useState<BoardCard | null>(null);
  return { card, set };
}

export function CardStack({
  cards,
  column,
  vm,
  drag,
}: Readonly<{
  cards: readonly BoardCard[];
  column: BoardColumn;
  vm: ProjectBoardViewModel;
  drag: BoardDrag;
}>) {
  return (
    <ul className="board-column__cards">
      {cards.map((card) => (
        <BoardCardItem
          key={card.id}
          card={card}
          stage={column.stage}
          busy={vm.busyIds.includes(card.id)}
          onOpen={() => vm.open(card.id)}
          onDragStart={() => drag.set(card)}
          onDragEnd={() => drag.set(null)}
        />
      ))}
    </ul>
  );
}

export function ColumnHead({
  column,
  count,
  folded,
  onToggle,
}: Readonly<{
  column: BoardColumn;
  count: number;
  folded: boolean;
  onToggle: () => void;
}>) {
  if (folded) {
    return (
      <button
        type="button"
        className="board-column__unfold"
        aria-expanded="false"
        aria-label={`Unfold ${column.name}, ${String(count)} ${count === 1 ? 'story' : 'stories'}`}
        title={`Unfold ${column.name}`}
        onClick={onToggle}
      >
        <span className="board-dot" aria-hidden="true" />
        <span className="board-column__count">{count}</span>
        <span className="board-column__name">{column.name}</span>
      </button>
    );
  }
  return (
    <div className="board-column__head">
      <span className="board-dot" aria-hidden="true" />
      <h3 className="board-column__name" title={column.name}>
        {column.name}
      </h3>
      <span className="board-column__count">{count}</span>
      <button
        type="button"
        className="board-column__fold"
        aria-expanded="true"
        aria-label={`Fold ${column.name}`}
        title="Fold column"
        onClick={onToggle}
      >
        <FoldIcon />
      </button>
    </div>
  );
}

function BoardColumnView({
  column,
  cards,
  vm,
  drag,
  folded,
  onToggle,
}: Readonly<{
  column: BoardColumn;
  cards: BoardCard[];
  vm: ProjectBoardViewModel;
  drag: BoardDrag;
  folded: boolean;
  onToggle: () => void;
}>) {
  const accepts = canDrop(drag.card, column);
  const closed = drag.card !== null && !accepts;
  const drop = useDropTarget(accepts, () => {
    if (drag.card) vm.move(drag.card.id, column.id);
    drag.set(null);
  });
  return (
    <section
      className="board-column"
      aria-label={column.name}
      data-color={column.color}
      data-folded={folded || undefined}
      data-closed={(closed && drag.card?.columnId !== column.id) || undefined}
      {...drop}
    >
      <ColumnHead
        column={column}
        count={cards.length}
        folded={folded}
        onToggle={onToggle}
      />
      {folded ? null : (
        <CardStack cards={cards} column={column} vm={vm} drag={drag} />
      )}
    </section>
  );
}

export function BoardColumns({
  vm,
  board,
  folds,
  onAddColumn,
}: Readonly<{
  vm: ProjectBoardViewModel;
  board: ProjectBoard;
  folds: FoldedColumns;
  onAddColumn: () => void;
}>) {
  const drag = useBoardDrag();
  return (
    <div className="board-columns">
      {board.columns.map((column) => (
        <BoardColumnView
          key={column.id}
          column={column}
          cards={vm.cards.filter((card) => card.columnId === column.id)}
          vm={vm}
          drag={drag}
          folded={folds.has(column.id)}
          onToggle={() => folds.toggle(column.id)}
        />
      ))}
      {board.permissions.canManage ? (
        <button
          type="button"
          className="board-columns__new"
          aria-label="Add a column"
          title="Add a column"
          onClick={onAddColumn}
        >
          <PlusIcon />
        </button>
      ) : null}
    </div>
  );
}
