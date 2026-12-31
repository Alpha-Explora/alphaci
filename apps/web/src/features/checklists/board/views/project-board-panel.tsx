'use client';

import './board.css';

import { useEffect, useState } from 'react';

import { LoadingRows } from '@/features/groups/workspace';

import type { AppRole } from '@/shared/api/contracts';

import { boardGroups } from '../../model/board-list-rules';
import { boardLanes, type BoardGrouping } from '../../model/board-lane-rules';
import {
  canEditBoard,
  needsFirstFeature,
  type ProjectBoard,
} from '../../model/board-rules';
import type { ImportStory } from '../../model/qa-import-types';
import { QaImportDialog, useQaImportViewModel } from '../../importing';
import {
  ArchiveRequirementDialog,
  RequirementDialog,
  useProjectRequirementsViewModel,
  useRequirementDialogViewModel,
  type ProjectRequirementsViewModel,
} from '../../requirements';
import {
  useBoardGrouping,
  useFoldedColumns,
} from '../view-models/use-board-layout';
import { useBoardView } from '../view-models/use-board-view';
import {
  useProjectBoardViewModel,
  type ProjectBoardViewModel,
} from '../view-models/use-project-board-view-model';
import { AddStoryDialog } from './add-story-dialog';
import { BoardColumns } from './board-columns';
import { CloseIcon } from './board-icons';
import { BoardLanes } from './board-lanes';
import { BoardList } from './board-list';
import { BoardNote } from './board-note';
import { BoardToolbar } from './board-toolbar';
import { ColumnsDialog } from './columns-dialog';
import { StoryPanel } from './story-panel';

type Dialog = { kind: 'columns' } | { kind: 'story'; featureId: string } | null;
const NO_IMPORT_STORIES: ImportStory[] = [];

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

type AddToFeature = (featureId: string) => void;

function rowAdd(
  canEdit: boolean,
  grouping: BoardGrouping,
  addStory: AddToFeature,
): AddToFeature | null {
  return canEdit && grouping === 'feature' ? addStory : null;
}

function assignable(board: ProjectBoard): ProjectBoard['people'] {
  return board.permissions.canAssign ? board.people : [];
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
        people={assignable(board)}
        featureId={dialog.featureId}
        onAdd={async (story, images) => {
          const failure = await vm.addStory(story, images);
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
  const [grouping] = useBoardGrouping();
  const folds = useFoldedColumns(deliveryProjectId);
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
  const importing = useQaImportViewModel(
    deliveryProjectId,
    'requirements',
    NO_IMPORT_STORIES,
    () => {
      requirements.reload();
      vm.reload();
    },
  );
  const canEdit = canEditBoard(board);
  const shape = needsFirstFeature(board) && view === 'board' ? 'start' : view;
  useFeatureRequest(newFeatureRequest, canEdit, newFeature);
  useFeatureCount(requirements, onFeatureCount);
  const addStory = (featureId: string) =>
    setDialog({ kind: 'story', featureId });
  const editColumns = () => setDialog({ kind: 'columns' });
  return (
    <>
      <BoardToolbar
        vm={vm}
        board={board}
        view={view}
        onView={setView}
        actions={{
          editColumns,
          addStory: () => addStory(vm.filters.featureId),
          newFeature,
          importStories: importing.show,
        }}
      />
      <BoardError vm={vm} />
      <BoardNote
        deliveryProjectId={deliveryProjectId}
        appRole={appRole}
        board={board}
        shown={vm.cards.length}
        onNewFeature={newFeature}
        onImport={importing.show}
        onOpenHistory={onOpenHistory}
      />
      {shape === 'board' && grouping === 'none' ? (
        <BoardColumns vm={vm} board={board} folds={folds} />
      ) : null}
      {shape === 'board' && grouping !== 'none' ? (
        <BoardLanes
          lanes={boardLanes(board, vm.cards, grouping)}
          vm={vm}
          board={board}
          folds={folds}
          feature={grouping !== 'feature'}
          onAddStory={rowAdd(canEdit, grouping, addStory)}
        />
      ) : null}
      {shape === 'list' ? (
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
      ) : null}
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
      <RequirementDialog vm={features} people={assignable(board)} />
      <QaImportDialog vm={importing} mode="requirements" />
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
