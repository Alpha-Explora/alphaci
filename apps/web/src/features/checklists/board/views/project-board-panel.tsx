'use client';

import './board.css';

import { useState } from 'react';

import { LoadingRows } from '@/features/groups/workspace';

import {
  canDrop,
  versionTitle,
  type BoardCard,
  type BoardColumn,
  type ProjectBoard,
} from '../../model/board-rules';
import {
  useProjectBoardViewModel,
  type ProjectBoardViewModel,
} from '../view-models/use-project-board-view-model';
import { AddStoryDialog } from './add-story-dialog';
import { BoardCardItem } from './board-card';
import { CloseIcon, PlusIcon } from './board-icons';
import { ColumnsDialog } from './columns-dialog';
import { StoryPanel } from './story-panel';

type Dialog = 'columns' | 'story' | null;

function BoardToolbar({
  vm,
  board,
  onOpen,
}: Readonly<{
  vm: ProjectBoardViewModel;
  board: ProjectBoard;
  onOpen: (dialog: Dialog) => void;
}>) {
  const { filters, setFilters } = vm;
  const active = board.iteration.status === 'active';
  return (
    <div className="board-toolbar">
      <h2 className="board-toolbar__title">
        {versionTitle(board.iteration.versionLabel)}
      </h2>
      <input
        type="search"
        className="hier-input board-toolbar__search"
        aria-label="Search stories"
        placeholder="Search stories"
        value={filters.search}
        onChange={(event) => setFilters({ search: event.target.value })}
      />
      <button
        type="button"
        className="board-toggle"
        aria-pressed={filters.mine}
        onClick={() => setFilters({ mine: !filters.mine })}
      >
        My stories
      </button>
      <select
        className="hier-select board-toolbar__feature"
        aria-label="Feature"
        value={filters.featureId}
        onChange={(event) => setFilters({ featureId: event.target.value })}
      >
        <option value="">All Features</option>
        {board.features.map((feature) => (
          <option key={feature.id} value={feature.id}>
            {feature.name}
          </option>
        ))}
      </select>
      {board.permissions.canManage ? (
        <span className="board-toolbar__actions">
          <button
            type="button"
            className="ghost-button"
            onClick={() => onOpen('columns')}
          >
            Edit columns
          </button>
          {active && board.features.length > 0 ? (
            <button
              type="button"
              className="primary-button"
              onClick={() => onOpen('story')}
            >
              <PlusIcon />
              Add story
            </button>
          ) : null}
        </span>
      ) : null}
    </div>
  );
}

function BoardNote({
  board,
  shown,
  onOpenChecklists,
}: Readonly<{
  board: ProjectBoard;
  shown: number;
  onOpenChecklists: () => void;
}>) {
  if (board.iteration.status !== 'active') {
    return (
      <p className="board-note" role="status">
        This version is delivered, so its stories no longer move.
      </p>
    );
  }
  if (board.cards.length === 0) {
    return (
      <p className="board-note" role="status">
        No stories yet. Stories belong to a Feature.{' '}
        <button
          type="button"
          className="inline-link"
          onClick={onOpenChecklists}
        >
          Open Checklists
        </button>
      </p>
    );
  }
  if (shown > 0) return null;
  return (
    <p className="board-note" role="status">
      No story matches these filters.
    </p>
  );
}

function BoardColumnView({
  column,
  cards,
  vm,
  dragging,
  setDragging,
}: Readonly<{
  column: BoardColumn;
  cards: BoardCard[];
  vm: ProjectBoardViewModel;
  dragging: BoardCard | null;
  setDragging: (card: BoardCard | null) => void;
}>) {
  const [over, setOver] = useState(false);
  const accepts = canDrop(dragging, column);
  const closed =
    dragging !== null && !accepts && dragging.columnId !== column.id;
  return (
    <section
      className="board-column"
      aria-label={column.name}
      data-color={column.color}
      data-over={(accepts && over) || undefined}
      data-closed={closed || undefined}
      onDragOver={(event) => {
        if (!accepts) return;
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setOver(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        if (dragging) vm.move(dragging.id, column.id);
        setDragging(null);
      }}
    >
      <h3 className="board-column__head">
        <span className="board-dot" aria-hidden="true" />
        <span className="board-column__name" title={column.name}>
          {column.name}
        </span>
        <span className="board-column__count">{cards.length}</span>
      </h3>
      <ul className="board-column__cards">
        {cards.map((card) => (
          <BoardCardItem
            key={card.id}
            card={card}
            stage={column.stage}
            busy={vm.busyIds.includes(card.id)}
            onOpen={() => vm.open(card.id)}
            onDragStart={() => setDragging(card)}
            onDragEnd={() => setDragging(null)}
          />
        ))}
      </ul>
    </section>
  );
}

function BoardDialogs({
  vm,
  board,
  dialog,
  onClose,
}: Readonly<{
  vm: ProjectBoardViewModel;
  board: ProjectBoard;
  dialog: Dialog;
  onClose: () => void;
}>) {
  if (dialog === 'columns')
    return (
      <ColumnsDialog board={board} onSave={vm.saveColumns} onClose={onClose} />
    );
  if (dialog === 'story')
    return (
      <AddStoryDialog
        features={board.features}
        featureId={vm.filters.featureId}
        onAdd={vm.addStory}
        onClose={onClose}
      />
    );
  return null;
}

function LoadedBoard({
  vm,
  board,
  onOpenChecklists,
}: Readonly<{
  vm: ProjectBoardViewModel;
  board: ProjectBoard;
  onOpenChecklists: () => void;
}>) {
  const [dragging, setDragging] = useState<BoardCard | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  return (
    <>
      <BoardToolbar vm={vm} board={board} onOpen={setDialog} />
      {vm.error && !vm.openCard ? (
        <p className="board-error" role="alert">
          {vm.error}
          <button
            type="button"
            className="board-icon-button"
            aria-label="Dismiss"
            onClick={vm.dismissError}
          >
            <CloseIcon />
          </button>
        </p>
      ) : null}
      <BoardNote
        board={board}
        shown={vm.cards.length}
        onOpenChecklists={onOpenChecklists}
      />
      <div className="board-columns">
        {board.columns.map((column) => (
          <BoardColumnView
            key={column.id}
            column={column}
            cards={vm.cards.filter((card) => card.columnId === column.id)}
            vm={vm}
            dragging={dragging}
            setDragging={setDragging}
          />
        ))}
        {board.permissions.canManage ? (
          <button
            type="button"
            className="board-columns__new"
            aria-label="Add a column"
            title="Add a column"
            onClick={() => setDialog('columns')}
          >
            <PlusIcon />
          </button>
        ) : null}
      </div>
      {vm.openCard ? (
        <StoryPanel
          key={vm.openCard.id}
          vm={vm}
          board={board}
          card={vm.openCard}
          onOpenChecklists={onOpenChecklists}
        />
      ) : null}
      <BoardDialogs
        vm={vm}
        board={board}
        dialog={dialog}
        onClose={() => setDialog(null)}
      />
    </>
  );
}

export function ProjectBoardPanel({
  deliveryProjectId,
  onOpenChecklists,
}: Readonly<{ deliveryProjectId: string; onOpenChecklists: () => void }>) {
  const vm = useProjectBoardViewModel(deliveryProjectId);
  if (vm.board) {
    return (
      <LoadedBoard
        vm={vm}
        board={vm.board}
        onOpenChecklists={onOpenChecklists}
      />
    );
  }
  if (vm.status === 'loading') return <LoadingRows rows={3} />;
  return (
    <div className="hier-state" role="alert">
      <h3 className="hier-state-title">The board did not load</h3>
      <p className="hier-state-text">{vm.loadError}</p>
      <button type="button" className="ghost-button" onClick={vm.reload}>
        Try again
      </button>
    </div>
  );
}
