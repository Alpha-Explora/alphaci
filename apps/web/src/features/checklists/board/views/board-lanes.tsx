'use client';

import { useState } from 'react';

import type { BoardLane } from '../../model/board-lane-rules';
import {
  canDrop,
  type BoardCard,
  type BoardColumn,
  type ProjectBoard,
} from '../../model/board-rules';
import type { FoldedColumns } from '../view-models/use-board-layout';
import { useBoardDrag, type BoardDrag } from '../view-models/use-board-drag';
import { useDropTarget } from '../view-models/use-drop-target';
import type { ProjectBoardViewModel } from '../view-models/use-project-board-view-model';
import { CardStack, ColumnHead } from './board-columns';
import { BoardGhost } from './board-ghost';
import { DownIcon, PlusIcon } from './board-icons';

function laneMove(
  lane: BoardLane,
  column: BoardColumn,
  card: BoardCard | null,
) {
  const inLane = card !== null && lane.cards.some(({ id }) => id === card.id);
  const accepts = inLane && canDrop(card, column);
  const home = inLane && card.columnId === column.id;
  return { accepts, closed: card !== null && !accepts && !home };
}

function LaneCell({
  lane,
  column,
  vm,
  drag,
  folded,
  feature,
}: Readonly<{
  lane: BoardLane;
  column: BoardColumn;
  vm: ProjectBoardViewModel;
  drag: BoardDrag;
  folded: boolean;
  feature: boolean;
}>) {
  const cards = lane.cards.filter((card) => card.columnId === column.id);
  const card = drag.held?.card ?? null;
  const { accepts, closed } = laneMove(lane, column, card);
  const drop = useDropTarget(accepts, drag.held, () => {
    if (card) vm.move(card.id, column.id);
    drag.land();
  });
  return (
    <div
      className="board-lane__cell"
      role="group"
      aria-label={`${lane.name}, ${column.name}`}
      data-closed={closed || undefined}
      {...drop}
    >
      {folded ? (
        <span className="board-lane__folded">{cards.length || ''}</span>
      ) : (
        <CardStack
          cards={cards}
          column={column}
          vm={vm}
          drag={drag}
          over={drop['data-over'] === true}
          feature={feature}
        />
      )}
    </div>
  );
}

function LaneRow({
  lane,
  board,
  vm,
  drag,
  folds,
  feature,
  onAddStory,
}: Readonly<{
  lane: BoardLane;
  board: ProjectBoard;
  vm: ProjectBoardViewModel;
  drag: BoardDrag;
  folds: FoldedColumns;
  feature: boolean;
  onAddStory: ((featureId: string) => void) | null;
}>) {
  const [open, setOpen] = useState(true);
  return (
    <section className="board-lane" aria-label={lane.name}>
      <div className="board-lane__bar">
        <button
          type="button"
          className="board-lane__head"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <DownIcon />
          <span>{lane.name}</span>
          <span className="board-column__count">{lane.cards.length}</span>
        </button>
        {onAddStory ? (
          <button
            type="button"
            className="board-text-button"
            aria-label={`Add a story to ${lane.name}`}
            onClick={() => onAddStory(lane.id)}
          >
            <PlusIcon />
            Add story
          </button>
        ) : null}
      </div>
      {open
        ? board.columns.map((column) => (
            <LaneCell
              key={column.id}
              lane={lane}
              column={column}
              vm={vm}
              drag={drag}
              folded={folds.has(column.id)}
              feature={feature}
            />
          ))
        : null}
    </section>
  );
}

export function BoardLanes({
  lanes,
  vm,
  board,
  folds,
  feature,
  onAddStory,
}: Readonly<{
  lanes: BoardLane[];
  vm: ProjectBoardViewModel;
  board: ProjectBoard;
  folds: FoldedColumns;
  feature: boolean;
  onAddStory: ((featureId: string) => void) | null;
}>) {
  const drag = useBoardDrag();
  const gridTemplateColumns = board.columns
    .map(({ id }) => (folds.has(id) ? '2.9rem' : 'minmax(12rem, 1fr)'))
    .join(' ');
  return (
    <div className="board-lanes" style={{ gridTemplateColumns }}>
      {board.columns.map((column) => (
        <div
          key={column.id}
          className="board-lanes__head"
          data-color={column.color}
          data-folded={folds.has(column.id) || undefined}
        >
          <ColumnHead
            column={column}
            count={
              vm.cards.filter((card) => card.columnId === column.id).length
            }
            folded={folds.has(column.id)}
            onToggle={() => folds.toggle(column.id)}
          />
        </div>
      ))}
      {lanes.map((lane) => (
        <LaneRow
          key={lane.id}
          lane={lane}
          board={board}
          vm={vm}
          drag={drag}
          folds={folds}
          feature={feature}
          onAddStory={onAddStory}
        />
      ))}
      <BoardGhost held={drag.held} columns={board.columns} feature={feature} />
    </div>
  );
}
