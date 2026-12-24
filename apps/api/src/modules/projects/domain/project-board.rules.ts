import type { PlatformAppRole } from '#kernel/ports/platform-admin.port';
import { canSetProgress, canSetVerification } from './qa-run-access.rules';

export const BOARD_STAGES = ['todo', 'in_progress', 'in_qa', 'done'] as const;
export type BoardStage = (typeof BOARD_STAGES)[number];

export const BOARD_COLORS = [
  'neutral',
  'blue',
  'amber',
  'green',
  'red',
  'violet',
  'teal',
  'rust',
] as const;
export type BoardColor = (typeof BOARD_COLORS)[number];

export const BOARD_MAX_COLUMNS = 12;
export const BOARD_COLUMN_NAME_MAX = 40;

export interface BoardColumnShape {
  id: string;
  stage: BoardStage;
  name: string;
  color: BoardColor;
}

export interface BoardColumnDraft {
  id?: string | undefined;
  stage: BoardStage;
  name: string;
  color: BoardColor;
}

export interface ColumnMove {
  fromColumnId: string;
  toColumnId: string;
}

export const DEFAULT_BOARD_COLUMNS: readonly BoardColumnShape[] = [
  { id: 'todo', stage: 'todo', name: 'To do', color: 'neutral' },
  {
    id: 'in_progress',
    stage: 'in_progress',
    name: 'In progress',
    color: 'blue',
  },
  { id: 'in_qa', stage: 'in_qa', name: 'In QA', color: 'amber' },
  { id: 'done', stage: 'done', name: 'Done', color: 'green' },
];

export interface StoryState {
  progress: 'todo' | 'in_progress' | 'done';
  verification: 'pending' | 'passed' | 'failed' | 'blocked' | null;
  accepted: boolean;
}

export function storyStage(story: StoryState): BoardStage {
  if (story.progress !== 'done') return story.progress;
  return story.verification === 'passed' ? 'done' : 'in_qa';
}

export function storyQaResult(
  story: StoryState,
): 'failed' | 'passed' | 'accepted' | null {
  if (story.verification === 'failed' || story.verification === 'blocked')
    return 'failed';
  if (storyStage(story) !== 'done') return null;
  return story.accepted ? 'accepted' : 'passed';
}

export const STAGE_PROGRESS = {
  todo: 'todo',
  in_progress: 'in_progress',
  in_qa: 'done',
} as const;

export function moveStages(
  role: PlatformAppRole,
  stage: BoardStage,
  writable: boolean,
): BoardStage[] {
  if (!writable) return [];
  if (stage === 'done') return canSetVerification(role) ? ['done'] : [];
  if (canSetProgress(role)) return ['todo', 'in_progress', 'in_qa'];
  return stage === 'in_qa' && canSetVerification(role) ? ['in_qa'] : [];
}

export function columnOf(
  columns: readonly BoardColumnShape[],
  stage: BoardStage,
  columnId: string | null,
): BoardColumnShape {
  const inStage = columns.filter((column) => column.stage === stage);
  const column = inStage.find(({ id }) => id === columnId) ?? inStage[0];
  if (!column) throw new Error(`The board has no column for ${stage}`);
  return column;
}

export function sortColumns<T extends { stage: BoardStage }>(
  columns: readonly T[],
): T[] {
  return BOARD_STAGES.flatMap((stage) =>
    columns.filter((column) => column.stage === stage),
  );
}

export type ColumnsProblem =
  | 'BOARD_COLUMNS_LIMIT'
  | 'BOARD_STAGE_EMPTY'
  | 'BOARD_COLUMN_NAME_INVALID'
  | 'BOARD_COLUMN_NAME_TAKEN'
  | 'BOARD_COLUMN_UNKNOWN'
  | 'BOARD_COLUMN_STAGE_FIXED';

function hasRepeat(values: readonly string[]): boolean {
  return new Set(values).size !== values.length;
}

function identityProblem(
  drafts: readonly BoardColumnDraft[],
  current: readonly BoardColumnShape[],
): ColumnsProblem | null {
  const kept = drafts.filter((draft) => draft.id !== undefined);
  if (hasRepeat(kept.map((draft) => draft.id ?? '')))
    return 'BOARD_COLUMN_UNKNOWN';
  for (const draft of kept) {
    const column = current.find(({ id }) => id === draft.id);
    if (!column) return 'BOARD_COLUMN_UNKNOWN';
    if (column.stage !== draft.stage) return 'BOARD_COLUMN_STAGE_FIXED';
  }
  return null;
}

export function columnsProblem(
  drafts: readonly BoardColumnDraft[],
  current: readonly BoardColumnShape[],
): ColumnsProblem | null {
  if (drafts.length > BOARD_MAX_COLUMNS) return 'BOARD_COLUMNS_LIMIT';
  const names = drafts.map((draft) => draft.name.trim());
  if (names.some((name) => !name || name.length > BOARD_COLUMN_NAME_MAX))
    return 'BOARD_COLUMN_NAME_INVALID';
  if (hasRepeat(names.map((name) => name.toLowerCase())))
    return 'BOARD_COLUMN_NAME_TAKEN';
  if (BOARD_STAGES.some((stage) => !drafts.some((d) => d.stage === stage)))
    return 'BOARD_STAGE_EMPTY';
  return identityProblem(drafts, current);
}

export function placeCard(
  card: { columnId: string; stage: BoardStage },
  drafts: readonly BoardColumnDraft[],
  moves: readonly ColumnMove[],
): number {
  const find = (id: string | undefined) =>
    id === undefined
      ? -1
      : drafts.findIndex(
          (draft) => draft.id === id && draft.stage === card.stage,
        );
  const kept = find(card.columnId);
  if (kept >= 0) return kept;
  const target = find(
    moves.find((move) => move.fromColumnId === card.columnId)?.toColumnId,
  );
  if (target >= 0) return target;
  return drafts.findIndex((draft) => draft.stage === card.stage);
}
