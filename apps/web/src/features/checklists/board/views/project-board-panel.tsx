'use client';

import './board.css';

import { useEffect, useState } from 'react';

import { LoadingRows } from '@/features/groups/workspace';

import type { AppRole } from '@/shared/api/contracts';

import { boardGroups } from '../../model/board-list-rules';
import {
  canDrop,
  type BoardCard,
  type BoardColumn,
  type ProjectBoard,
} from '../../model/board-rules';
import {
  ArchiveRequirementDialog,
  RequirementDialog,
  useProjectRequirementsViewModel,
  useRequirementDialogViewModel,
  type ProjectRequirementsViewModel,
} from '../../requirements';
import { useBoardView } from '../view-models/use-board-view';
import {
  useProjectBoardViewModel,
  type ProjectBoardViewModel,
} from '../view-models/use-project-board-view-model';
import { AddStoryDialog } from './add-story-dialog';
import { BoardCardItem } from './board-card';
import { CloseIcon, PlusIcon } from './board-icons';
import { BoardList } from './board-list';
import { BoardNote } from './board-note';
import { BoardToolbar } from './board-toolbar';
import { ColumnsDialog } from './columns-dialog';
import { StoryPanel } from './story-panel';

type Dialog = { kind: 'columns' } | { kind: 'story'; featureId: string } | null;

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

function BoardColumns({
  vm,
  board,
  onAddColumn,
}: Readonly<{
  vm: ProjectBoardViewModel;
  board: ProjectBoard;
  onAddColumn: () => void;
}>) {
  const [dragging, setDragging] = useState<BoardCard | null>(null);
  return (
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
          onClick={onAddColumn}
        >
          <PlusIcon />
        </button>
      ) : null}
    </div>
  );
}

function BoardError({ vm }: Readonly<{ vm: ProjectBoardViewModel }>) {
  if (!vm.error || vm.openCard) return null;
  return (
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
  );
}

function BoardDialogs({
  vm,
  board,
  dialog,
  onStoryAdded,
  onClose,
}: Readonly<{
  vm: ProjectBoardViewModel;
  board: ProjectBoard;
  dialog: Dialog;
  onStoryAdded: () => void;
  onClose: () => void;
}>) {
  if (dialog?.kind === 'columns')
    return (
      <ColumnsDialog board={board} onSave={vm.saveColumns} onClose={onClose} />
    );
  if (dialog?.kind === 'story')
    return (
      <AddStoryDialog
        features={board.features}
        featureId={dialog.featureId}
        onAdd={async (story) => {
          const failure = await vm.addStory(story);
          if (!failure) onStoryAdded();
          return failure;
        }}
        onClose={onClose}
      />
    );
  return null;
}

export interface ProjectBoardProps {
  deliveryProjectId: string;
  appRole: AppRole | null | undefined;
  onOpenHistory?: () => void;
  newFeatureRequest?: number;
  onFeatureCount?: (count: number) => void;
}

function useFeatureRequest(
  request: number,
  allowed: boolean,
  openCreate: () => void,
) {
  const [handled, setHandled] = useState(0);
  if (allowed && request > 0 && request !== handled) {
    setHandled(request);
    openCreate();
  }
}

function useFeatureCount(
  requirements: ProjectRequirementsViewModel,
  onFeatureCount: ((count: number) => void) | undefined,
) {
  const count =
    requirements.status === 'ready' ? requirements.functional.length : null;
  useEffect(() => {
    if (count !== null) onFeatureCount?.(count);
  }, [count, onFeatureCount]);
}

function LoadedBoard({
  vm,
  board,
  deliveryProjectId,
  appRole,
  onOpenHistory,
  newFeatureRequest = 0,
  onFeatureCount,
}: Readonly<
  ProjectBoardProps & { vm: ProjectBoardViewModel; board: ProjectBoard }
>) {
  const [view, setView] = useBoardView();
  const [dialog, setDialog] = useState<Dialog>(null);
  const requirements = useProjectRequirementsViewModel({
    deliveryProjectId,
    enabled: true,
    appRole,
  });
  const features = useRequirementDialogViewModel({
    deliveryProjectId,
    onSaved: (saved) => {
      requirements.applyRequirement(saved);
      vm.reload();
    },
  });
  const newFeature = () => features.openCreate('functional');
  const canEdit =
    board.permissions.canManage && board.iteration.status === 'active';
  useFeatureRequest(newFeatureRequest, canEdit, newFeature);
  useFeatureCount(requirements, onFeatureCount);
  const addStory = (featureId: string) =>
    setDialog({ kind: 'story', featureId });
  const editColumns = () => setDialog({ kind: 'columns' });
  return (
    <>
      <BoardToolbar
        deliveryProjectId={deliveryProjectId}
        vm={vm}
        board={board}
        view={view}
        onView={(next) => {
          vm.setFilters({ featureId: '' });
          setView(next);
        }}
        actions={{
          editColumns,
          addStory: () => addStory(vm.filters.featureId),
          newFeature,
          imported: () => {
            requirements.reload();
            vm.reload();
          },
        }}
      />
      <BoardError vm={vm} />
      <BoardNote
        deliveryProjectId={deliveryProjectId}
        appRole={appRole}
        board={board}
        shown={vm.cards.length}
        onNewFeature={newFeature}
        onOpenHistory={onOpenHistory}
      />
      {view === 'board' ? (
        <BoardColumns vm={vm} board={board} onAddColumn={editColumns} />
      ) : (
        <BoardList
          groups={boardGroups(
            board,
            vm.cards,
            [...requirements.functional, ...requirements.system],
            vm.filters,
          )}
          board={board}
          canEdit={canEdit}
          dialog={features}
          onOpen={vm.open}
          onAddStory={addStory}
        />
      )}
      {vm.openCard ? (
        <StoryPanel
          key={vm.openCard.id}
          vm={vm}
          board={board}
          card={vm.openCard}
          deliveryProjectId={deliveryProjectId}
          requirements={requirements}
        />
      ) : null}
      <BoardDialogs
        vm={vm}
        board={board}
        dialog={dialog}
        onStoryAdded={requirements.reload}
        onClose={() => setDialog(null)}
      />
      <RequirementDialog vm={features} />
      <ArchiveRequirementDialog vm={features} />
    </>
  );
}

export function ProjectBoardPanel(props: Readonly<ProjectBoardProps>) {
  const vm = useProjectBoardViewModel(props.deliveryProjectId);
  if (vm.board) return <LoadedBoard {...props} vm={vm} board={vm.board} />;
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
