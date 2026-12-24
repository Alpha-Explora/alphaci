'use client';

import { QaImportControl } from '../../importing';
import { BOARD_GROUPINGS } from '../../model/board-lane-rules';
import { boardDone, type BoardView } from '../../model/board-list-rules';
import { versionTitle, type ProjectBoard } from '../../model/board-rules';
import { useBoardGrouping } from '../view-models/use-board-layout';
import type { ProjectBoardViewModel } from '../view-models/use-project-board-view-model';
import { FilterIcon, PlusIcon, SearchIcon, ViewIcon } from './board-icons';
import { BoardToolMenu, MenuChoice } from './board-tool-menu';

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

function SearchField({ vm }: Readonly<{ vm: ProjectBoardViewModel }>) {
  return (
    <label className="board-search">
      <SearchIcon />
      <input
        type="search"
        aria-label="Search stories"
        placeholder="Search"
        value={vm.filters.search}
        onChange={(event) => vm.setFilters({ search: event.target.value })}
      />
    </label>
  );
}

function FilterTool({
  vm: { filters, setFilters },
  board,
}: Readonly<{ vm: ProjectBoardViewModel; board: ProjectBoard }>) {
  const count = Number(filters.mine) + Number(filters.featureId !== '');
  return (
    <BoardToolMenu label="Filter" icon={<FilterIcon />} count={count}>
      {() => (
        <>
          <MenuChoice
            chosen={filters.mine}
            onChoose={() => setFilters({ mine: !filters.mine })}
          >
            My stories
          </MenuChoice>
          <p>Feature</p>
          {[{ id: '', name: 'All Features' }, ...board.features].map(
            ({ id, name }) => (
              <MenuChoice
                key={id}
                chosen={filters.featureId === id}
                onChoose={() => setFilters({ featureId: id })}
              >
                {name}
              </MenuChoice>
            ),
          )}
        </>
      )}
    </BoardToolMenu>
  );
}

function ViewTool({
  editColumns,
}: Readonly<{ editColumns: (() => void) | null }>) {
  const [grouping, setGrouping] = useBoardGrouping();
  return (
    <BoardToolMenu label="View" icon={<ViewIcon />}>
      {(close) => (
        <>
          <p>Group into rows by</p>
          {BOARD_GROUPINGS.map(({ id, label }) => (
            <MenuChoice
              key={id}
              chosen={grouping === id}
              onChoose={() => {
                setGrouping(id);
                close();
              }}
            >
              {label}
            </MenuChoice>
          ))}
          {editColumns ? (
            <>
              <hr />
              <button
                type="button"
                onClick={() => {
                  close();
                  editColumns();
                }}
              >
                Edit columns
              </button>
            </>
          ) : null}
        </>
      )}
    </BoardToolMenu>
  );
}

function FeatureActions({
  deliveryProjectId,
  actions,
}: Readonly<{ deliveryProjectId: string; actions: BoardActions }>) {
  return (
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
  const { canManage } = board.permissions;
  const canWrite = canManage && board.iteration.status === 'active';
  return (
    <div className="board-toolbar">
      <h2 className="board-toolbar__title">
        {versionTitle(board.iteration.versionLabel)}
      </h2>
      <span className="board-toolbar__done">{boardDone(board)}</span>
      <ViewSwitch view={view} onView={onView} />
      <div className="board-toolbar__tools">
        <SearchField vm={vm} />
        <FilterTool vm={vm} board={board} />
        {view === 'board' ? (
          <ViewTool editColumns={canManage ? actions.editColumns : null} />
        ) : null}
        {view === 'list' && canWrite ? (
          <FeatureActions
            deliveryProjectId={deliveryProjectId}
            actions={actions}
          />
        ) : null}
        {canWrite && board.features.length > 0 ? (
          <button
            type="button"
            className="primary-button"
            onClick={actions.addStory}
          >
            <PlusIcon />
            Add story
          </button>
        ) : null}
      </div>
    </div>
  );
}
