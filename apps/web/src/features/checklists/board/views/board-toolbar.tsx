'use client';

import { QaImportControl } from '../../importing';
import {
  BOARD_GROUPINGS,
  boardGroupingFrom,
} from '../../model/board-lane-rules';
import type { BoardView } from '../../model/board-list-rules';
import { versionTitle, type ProjectBoard } from '../../model/board-rules';
import { useBoardGrouping } from '../view-models/use-board-layout';
import type { ProjectBoardViewModel } from '../view-models/use-project-board-view-model';
import { PlusIcon } from './board-icons';

const VIEWS: ReadonlyArray<{ id: BoardView; label: string }> = [
  { id: 'board', label: 'Board' },
  { id: 'list', label: 'List' },
];

export interface BoardActions {
  editColumns: () => void;
  addStory: () => void;
  newFeature: () => void;
  imported: () => void;
}

function ViewSwitch({
  view,
  onView,
}: Readonly<{ view: BoardView; onView: (view: BoardView) => void }>) {
  return (
    <div className="board-views" role="group" aria-label="Show stories as">
      {VIEWS.map(({ id, label }) => (
        <button
          key={id}
          type="button"
          aria-pressed={view === id}
          onClick={() => onView(id)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function ManagerActions({
  deliveryProjectId,
  board,
  view,
  actions,
}: Readonly<{
  deliveryProjectId: string;
  board: ProjectBoard;
  view: BoardView;
  actions: BoardActions;
}>) {
  if (!board.permissions.canManage) return null;
  const active = board.iteration.status === 'active';
  const list = view === 'list' && active;
  return (
    <span className="board-toolbar__actions">
      {view === 'board' ? (
        <button
          type="button"
          className="ghost-button"
          onClick={actions.editColumns}
        >
          Edit columns
        </button>
      ) : null}
      {list ? (
        <>
          <QaImportControl
            projectId={deliveryProjectId}
            mode="requirements"
            label="Import"
            onImported={actions.imported}
          />
          <button
            type="button"
            className="ghost-button"
            onClick={actions.newFeature}
          >
            New Feature
          </button>
        </>
      ) : null}
      {active && board.features.length > 0 ? (
        <button
          type="button"
          className="primary-button"
          onClick={actions.addStory}
        >
          <PlusIcon />
          Add story
        </button>
      ) : null}
    </span>
  );
}

function FeatureFilter({
  vm: { filters, setFilters },
  board,
}: Readonly<{ vm: ProjectBoardViewModel; board: ProjectBoard }>) {
  return (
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
  );
}

function GroupingSelect() {
  const [grouping, setGrouping] = useBoardGrouping();
  return (
    <select
      className="hier-select board-toolbar__feature"
      aria-label="Group stories"
      value={grouping}
      onChange={(event) => setGrouping(boardGroupingFrom(event.target.value))}
    >
      {BOARD_GROUPINGS.map(({ id, label }) => (
        <option key={id} value={id}>
          {label}
        </option>
      ))}
    </select>
  );
}

export function BoardToolbar({
  deliveryProjectId,
  vm,
  board,
  view,
  onView,
  actions,
}: Readonly<{
  deliveryProjectId: string;
  vm: ProjectBoardViewModel;
  board: ProjectBoard;
  view: BoardView;
  onView: (view: BoardView) => void;
  actions: BoardActions;
}>) {
  const { filters, setFilters } = vm;
  return (
    <div className="board-toolbar">
      <h2 className="board-toolbar__title">
        {versionTitle(board.iteration.versionLabel)}
      </h2>
      <ViewSwitch view={view} onView={onView} />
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
      {view === 'board' ? (
        <>
          <FeatureFilter vm={vm} board={board} />
          <GroupingSelect />
        </>
      ) : null}
      <ManagerActions
        deliveryProjectId={deliveryProjectId}
        board={board}
        view={view}
        actions={actions}
      />
    </div>
  );
}
