'use client';

import { Fragment } from 'react';

import {
  canDrop,
  landingIndex,
  type BoardCard,
  type BoardColumn,
  type ProjectBoard,
} from '../../model/board-rules';
import type { FoldedColumns } from '../view-models/use-board-layout';
import { useBoardDrag, type BoardDrag } from '../view-models/use-board-drag';
import { useDropTarget } from '../view-models/use-drop-target';
import type { ProjectBoardViewModel } from '../view-models/use-project-board-view-model';
import { BoardCardItem } from './board-card';
import { BoardGhost } from './board-ghost';
import { FoldIcon } from './board-icons';

export function CardStack({
  cards,
  column,
  vm,
  drag,
  over,
  feature = true,
}: Readonly<{
  cards: readonly BoardCard[];
  column: BoardColumn;
  vm: ProjectBoardViewModel;
  drag: BoardDrag;
  over: boolean;
  feature?: boolean;
}>) {
  const { held } = drag;
  const slotAt =
    over && held ? landingIndex(cards, vm.cards, held.card.id) : -1;
  const slot = (
    <li
      className="board-slot"
      style={{ height: held?.height }}
      aria-hidden="true"
    />
  );
  return (
    <ul className="board-column__cards">
      {cards.map((card, index) => (
        <Fragment key={card.id}>
          {index === slotAt ? slot : null}
          <BoardCardItem
            card={card}
            stage={column.stage}
            feature={feature}
            busy={vm.busyIds.includes(card.id)}
            dragging={held?.card.id === card.id}
            landed={drag.landedId === card.id}
            onOpen={() => vm.open(card.id)}
            onDragStart={(event) => drag.start(card, event)}
            onDragEnd={drag.end}
          />
        </Fragment>
      ))}
      {slotAt === cards.length ? slot : null}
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
  const card = drag.held?.card ?? null;
  const accepts = canDrop(card, column);
  const closed = card !== null && !accepts;
  const drop = useDropTarget(accepts, drag.held, () => {
    if (card) vm.move(card.id, column.id);
    drag.land();
  });
  return (
    <section
      className="board-column"
      aria-label={column.name}
      data-color={column.color}
      data-folded={folded || undefined}
      data-closed={(closed && card.columnId !== column.id) || undefined}
      {...drop}
    >
      <ColumnHead
        column={column}
        count={cards.length}
        folded={folded}
        onToggle={onToggle}
      />
      {folded ? null : (
        <CardStack
          cards={cards}
          column={column}
          vm={vm}
          drag={drag}
          over={drop['data-over'] === true}
        />
      )}
    </section>
  );
}

export function BoardColumns({
  vm,
  board,
  folds,
}: Readonly<{
  vm: ProjectBoardViewModel;
  board: ProjectBoard;
  folds: FoldedColumns;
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
      <BoardGhost held={drag.held} columns={board.columns} />
    </div>
  );
}
