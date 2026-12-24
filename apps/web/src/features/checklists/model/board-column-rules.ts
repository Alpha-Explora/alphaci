import type {
  BoardColor,
  BoardColumn,
  BoardStage,
  SaveBoardColumnsRequest,
} from '@/shared/api/contracts';

export const BOARD_MAX_COLUMNS = 12;
export const COLUMN_NAME_MAX = 40;

export const BOARD_STAGES: ReadonlyArray<{
  id: BoardStage;
  label: string;
  hint: string;
}> = [
  { id: 'todo', label: 'To do', hint: 'Not started yet' },
  { id: 'in_progress', label: 'In progress', hint: 'Being worked on' },
  { id: 'in_qa', label: 'In QA', hint: 'Tells QA the story is ready' },
  { id: 'done', label: 'Done', hint: 'QA passed the story' },
];

export const COLOR_LABELS: Readonly<Record<BoardColor, string>> = {
  neutral: 'Grey',
  blue: 'Blue',
  amber: 'Amber',
  green: 'Green',
  red: 'Red',
  violet: 'Violet',
  teal: 'Teal',
  rust: 'Rust',
};

export const BOARD_COLORS = Object.keys(COLOR_LABELS) as BoardColor[];

export interface ColumnDraft {
  key: string;
  id: string | null;
  stage: BoardStage;
  name: string;
  color: BoardColor;
}

export interface RemovedColumn {
  id: string;
  name: string;
  stage: BoardStage;
  toColumnId: string;
}

export interface ColumnsDraft {
  columns: ColumnDraft[];
  removed: RemovedColumn[];
}

export function columnsDraftOf(columns: readonly BoardColumn[]): ColumnsDraft {
  return {
    columns: columns.map((column) => ({ ...column, key: column.id })),
    removed: [],
  };
}

export function stageColumns(
  draft: ColumnsDraft,
  stage: BoardStage,
): ColumnDraft[] {
  return draft.columns.filter((column) => column.stage === stage);
}

export function addColumn(
  draft: ColumnsDraft,
  stage: BoardStage,
  key: string,
): ColumnsDraft {
  if (draft.columns.length >= BOARD_MAX_COLUMNS) return draft;
  const column = { key, id: null, stage, name: '', color: 'neutral' as const };
  return { ...draft, columns: [...draft.columns, column] };
}

export function editColumn(
  draft: ColumnsDraft,
  key: string,
  patch: Partial<Pick<ColumnDraft, 'name' | 'color'>>,
): ColumnsDraft {
  return {
    ...draft,
    columns: draft.columns.map((column) =>
      column.key === key ? { ...column, ...patch } : column,
    ),
  };
}

export function moveColumn(
  draft: ColumnsDraft,
  key: string,
  step: -1 | 1,
): ColumnsDraft {
  const column = draft.columns.find((entry) => entry.key === key);
  if (!column) return draft;
  const siblings = stageColumns(draft, column.stage);
  const other = siblings[siblings.indexOf(column) + step];
  if (!other) return draft;
  return {
    ...draft,
    columns: draft.columns.map((entry) => {
      if (entry === column) return other;
      return entry === other ? column : entry;
    }),
  };
}

export function moveTargets(
  draft: ColumnsDraft,
  stage: BoardStage,
): Array<{ id: string; name: string }> {
  return stageColumns(draft, stage).flatMap(({ id, name }) =>
    id ? [{ id, name }] : [],
  );
}

export function removeColumn(draft: ColumnsDraft, key: string): ColumnsDraft {
  const column = draft.columns.find((entry) => entry.key === key);
  if (!column || stageColumns(draft, column.stage).length === 1) return draft;
  const next = {
    ...draft,
    columns: draft.columns.filter((entry) => entry !== column),
  };
  const fallback = moveTargets(next, column.stage)[0]?.id ?? '';
  const removed = draft.removed.map((entry) =>
    entry.toColumnId === column.id ? { ...entry, toColumnId: fallback } : entry,
  );
  if (!column.id) return { ...next, removed };
  return {
    ...next,
    removed: [
      ...removed,
      {
        id: column.id,
        name: column.name,
        stage: column.stage,
        toColumnId: fallback,
      },
    ],
  };
}

export function sendRemovedTo(
  draft: ColumnsDraft,
  removedId: string,
  toColumnId: string,
): ColumnsDraft {
  return {
    ...draft,
    removed: draft.removed.map((entry) =>
      entry.id === removedId ? { ...entry, toColumnId } : entry,
    ),
  };
}

export function columnsDraftProblem(draft: ColumnsDraft): string | null {
  const names = draft.columns.map(({ name }) => name.trim().toLowerCase());
  if (names.some((name) => !name)) return 'Give every column a name.';
  if (new Set(names).size !== names.length)
    return 'Two columns cannot have the same name.';
  return null;
}

export function columnsRequest(draft: ColumnsDraft): SaveBoardColumnsRequest {
  return {
    columns: BOARD_STAGES.flatMap(({ id: stage }) =>
      stageColumns(draft, stage).map(({ id, name, color }) => ({
        ...(id ? { id } : {}),
        stage,
        name: name.trim(),
        color,
      })),
    ),
    moves: draft.removed
      .filter(({ toColumnId }) => toColumnId)
      .map(({ id, toColumnId }) => ({ fromColumnId: id, toColumnId })),
  };
}
