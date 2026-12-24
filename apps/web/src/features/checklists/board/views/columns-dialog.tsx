'use client';

import { useState } from 'react';

import { FormDialog } from '@/features/groups/workspace';

import {
  addColumn,
  BOARD_COLORS,
  BOARD_MAX_COLUMNS,
  BOARD_STAGES,
  COLOR_LABELS,
  COLUMN_NAME_MAX,
  columnsDraftOf,
  columnsDraftProblem,
  editColumn,
  moveColumn,
  moveTargets,
  removeColumn,
  sendRemovedTo,
  stageColumns,
  type ColumnDraft,
  type ColumnsDraft,
  type RemovedColumn,
} from '../../model/board-column-rules';
import type {
  BoardColor,
  BoardStage,
  ProjectBoard,
} from '../../model/board-rules';
import { DownIcon, PlusIcon, TrashIcon, UpIcon } from './board-icons';

type Change = (next: (draft: ColumnsDraft) => ColumnsDraft) => void;

function ColumnRow({
  column,
  index,
  count,
  change,
}: Readonly<{
  column: ColumnDraft;
  index: number;
  count: number;
  change: Change;
}>) {
  const name = column.name.trim() || 'new column';
  return (
    <li className="board-columns__row" data-color={column.color}>
      <span className="board-dot" aria-hidden="true" />
      <input
        className="hier-input"
        aria-label={`Name of ${name}`}
        placeholder="Column name"
        value={column.name}
        maxLength={COLUMN_NAME_MAX}
        data-autofocus={column.id ? undefined : true}
        autoComplete="off"
        onChange={(event) =>
          change((draft) =>
            editColumn(draft, column.key, { name: event.target.value }),
          )
        }
      />
      <select
        className="hier-select"
        aria-label={`Colour of ${name}`}
        value={column.color}
        onChange={(event) =>
          change((draft) =>
            editColumn(draft, column.key, {
              color: event.target.value as BoardColor,
            }),
          )
        }
      >
        {BOARD_COLORS.map((color) => (
          <option key={color} value={color}>
            {COLOR_LABELS[color]}
          </option>
        ))}
      </select>
      <button
        type="button"
        className="board-icon-button"
        aria-label={`Move ${name} earlier`}
        disabled={index === 0}
        onClick={() => change((draft) => moveColumn(draft, column.key, -1))}
      >
        <UpIcon />
      </button>
      <button
        type="button"
        className="board-icon-button"
        aria-label={`Move ${name} later`}
        disabled={index === count - 1}
        onClick={() => change((draft) => moveColumn(draft, column.key, 1))}
      >
        <DownIcon />
      </button>
      <button
        type="button"
        className="board-icon-button"
        aria-label={`Delete ${name}`}
        title={count === 1 ? 'Each stage keeps one column' : 'Delete'}
        disabled={count === 1}
        onClick={() => change((draft) => removeColumn(draft, column.key))}
      >
        <TrashIcon />
      </button>
    </li>
  );
}

function RemovedRow({
  removed,
  cardCount,
  targets,
  change,
}: Readonly<{
  removed: RemovedColumn;
  cardCount: number;
  targets: ReadonlyArray<{ id: string; name: string }>;
  change: Change;
}>) {
  if (cardCount === 0 || targets.length === 0) return null;
  return (
    <li className="board-columns__removed">
      <label>
        {`Move ${String(cardCount)} ${cardCount === 1 ? 'card' : 'cards'} from ${removed.name} to`}
        <select
          className="hier-select"
          value={removed.toColumnId}
          onChange={(event) =>
            change((draft) =>
              sendRemovedTo(draft, removed.id, event.target.value),
            )
          }
        >
          {targets.map((target) => (
            <option key={target.id} value={target.id}>
              {target.name}
            </option>
          ))}
        </select>
      </label>
    </li>
  );
}

function StageGroup({
  stage,
  label,
  hint,
  draft,
  board,
  change,
  onAdd,
}: Readonly<{
  stage: BoardStage;
  label: string;
  hint: string;
  draft: ColumnsDraft;
  board: ProjectBoard;
  change: Change;
  onAdd: () => void;
}>) {
  const columns = stageColumns(draft, stage);
  return (
    <fieldset className="board-columns__stage">
      <legend>
        {label} <small>{hint}</small>
      </legend>
      <ul>
        {columns.map((column, index) => (
          <ColumnRow
            key={column.key}
            column={column}
            index={index}
            count={columns.length}
            change={change}
          />
        ))}
        {draft.removed
          .filter((removed) => removed.stage === stage)
          .map((removed) => (
            <RemovedRow
              key={removed.id}
              removed={removed}
              cardCount={
                board.cards.filter((card) => card.columnId === removed.id)
                  .length
              }
              targets={moveTargets(draft, stage)}
              change={change}
            />
          ))}
      </ul>
      <button
        type="button"
        className="board-columns__add"
        aria-label={`Add a column to ${label}`}
        disabled={draft.columns.length >= BOARD_MAX_COLUMNS}
        onClick={onAdd}
      >
        <PlusIcon />
        Add column
      </button>
    </fieldset>
  );
}

export function ColumnsDialog({
  board,
  onSave,
  onClose,
}: Readonly<{
  board: ProjectBoard;
  onSave: (draft: ColumnsDraft) => Promise<string | null>;
  onClose: () => void;
}>) {
  const [draft, setDraft] = useState(() => columnsDraftOf(board.columns));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState(0);

  async function save() {
    const problem = columnsDraftProblem(draft);
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(true);
    const failure = await onSave(draft);
    setSaving(false);
    if (failure) setError(failure);
    else onClose();
  }

  function add(stage: BoardStage) {
    setAdded(added + 1);
    setDraft(addColumn(draft, stage, `new-${String(added)}`));
  }

  return (
    <FormDialog
      open
      portal
      onClose={onClose}
      title="Edit columns"
      description="Everyone in this Project sees the same columns. Each one belongs to a stage, so QA still knows when a story is ready."
      submitLabel="Save columns"
      submitting={saving}
      error={error}
      onSubmit={() => void save()}
    >
      <div className="board-form">
        {BOARD_STAGES.map(({ id, label, hint }) => (
          <StageGroup
            key={id}
            stage={id}
            label={label}
            hint={hint}
            draft={draft}
            board={board}
            change={(next) => setDraft(next)}
            onAdd={() => add(id)}
          />
        ))}
      </div>
    </FormDialog>
  );
}
