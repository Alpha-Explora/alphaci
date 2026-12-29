import type {
  BoardCard,
  BoardColumn,
  BoardStage,
  ProjectBoard,
  TodoPerson,
} from '@/shared/api/contracts';

import { dueLabel, dueState } from './backlog-schedule-rules';
import { qaCodeMessage } from './qa-error-messages';
import { errorCode, errorStatus } from './wire-readers';

export type {
  BoardCard,
  BoardColor,
  BoardColumn,
  BoardStage,
  ProjectBoard,
} from '@/shared/api/contracts';

export interface BoardFilters {
  search: string;
  mine: boolean;
  featureId: string;
}

export const NO_BOARD_FILTERS: BoardFilters = {
  search: '',
  mine: false,
  featureId: '',
};

export function filterCards(
  board: Pick<ProjectBoard, 'cards' | 'viewerId'>,
  filters: BoardFilters,
): BoardCard[] {
  const search = filters.search.trim().toLowerCase();
  return board.cards.filter(
    (card) =>
      (!filters.mine || card.assignee?.id === board.viewerId) &&
      (!filters.featureId || card.requirementId === filters.featureId) &&
      (!search ||
        `${card.title} ${card.featureName}`.toLowerCase().includes(search)),
  );
}

export function canDrop(
  card: Pick<BoardCard, 'columnId' | 'moveStages'> | null,
  column: Pick<BoardColumn, 'id' | 'stage'>,
): boolean {
  return (
    card !== null &&
    card.columnId !== column.id &&
    card.moveStages.includes(column.stage)
  );
}

export function columnChoices(
  card: BoardCard,
  columns: readonly BoardColumn[],
): BoardColumn[] {
  return columns.filter(
    (column) => column.id === card.columnId || canDrop(card, column),
  );
}

export function landingIndex(
  cards: readonly Pick<BoardCard, 'id'>[],
  order: readonly Pick<BoardCard, 'id'>[],
  cardId: string,
): number {
  const position = (id: string) => order.findIndex((card) => card.id === id);
  const after = cards.findIndex(({ id }) => position(id) > position(cardId));
  return after < 0 ? cards.length : after;
}

export function withCard(
  board: ProjectBoard,
  cardId: string,
  patch: Partial<BoardCard>,
): ProjectBoard {
  return {
    ...board,
    cards: board.cards.map((card) =>
      card.id === cardId ? { ...card, ...patch } : card,
    ),
  };
}

export function versionTitle(versionLabel: string): string {
  return `Version ${versionLabel.replace(/^v/i, '')}`;
}

export function canEditBoard(
  board: Pick<ProjectBoard, 'permissions' | 'iteration'>,
): boolean {
  return board.permissions.canManage && board.iteration.status === 'active';
}

export function needsFirstFeature(
  board: Pick<ProjectBoard, 'permissions' | 'iteration' | 'features'>,
): boolean {
  return canEditBoard(board) && board.features.length === 0;
}

export function personName(person: TodoPerson): string {
  return person.name ?? person.login ?? 'Someone';
}

export function personLabel(
  person: TodoPerson,
  among: readonly TodoPerson[],
): string {
  const name = personName(person);
  const shared = among.some(
    (other) => other.id !== person.id && personName(other) === name,
  );
  return shared && person.login ? `${name} (@${person.login})` : name;
}

export function personInitials(person: TodoPerson): string {
  const parts = personName(person)
    .split(/[-_.\s]+/)
    .filter(Boolean);
  const letters =
    parts.length > 1
      ? parts.slice(0, 2).map((part) => part.charAt(0))
      : [(parts[0] ?? '?').slice(0, 2)];
  return letters.join('').toUpperCase();
}

export function isUrgent(
  card: Pick<BoardCard, 'priority'>,
  stage: BoardStage,
): boolean {
  return card.priority === 'urgent' && stage !== 'done';
}

const TITLE_LEAD = /^as an? [^,.]{1,60}, i (?:can|want to|need to) /i;

export function splitTitle(title: string): { lead: string; rest: string } {
  const lead = TITLE_LEAD.exec(title.trim())?.[0] ?? '';
  return { lead, rest: title.trim().slice(lead.length) };
}

export interface CardNote {
  plain: string[];
  alert: { failed: boolean; texts: string[] };
}

export function cardNote(
  card: Pick<BoardCard, 'dueDate' | 'priority' | 'qaResult'>,
  stage: BoardStage,
  today: string,
): CardNote {
  const due = cardDue(card, stage, today);
  const failed = card.qaResult === 'failed';
  const plain = card.qaResult === 'accepted' ? ['Accepted'] : [];
  if (card.priority === 'high' && stage !== 'done') plain.unshift('High');
  const texts = failed ? ['QA failed'] : [];
  if (due) (due.late ? texts : plain).push(due.text);
  return { plain, alert: { failed, texts } };
}

export function cardDue(
  card: Pick<BoardCard, 'dueDate'>,
  stage: BoardStage,
  today: string,
): { text: string; late: boolean } | null {
  if (!card.dueDate || stage === 'done') return null;
  const state = dueState({ dueDate: card.dueDate, progress: 'todo' }, today);
  return { text: dueLabel(card.dueDate, today), late: state === 'overdue' };
}

export function assigneeChoices(
  people: readonly TodoPerson[],
  assignee: TodoPerson | null,
): TodoPerson[] {
  const listed = !assignee || people.some(({ id }) => id === assignee.id);
  return listed ? [...people] : [...people, assignee];
}

const CODE_COPY: Readonly<Record<string, string>> = {
  BOARD_CARD_NOT_FOUND: 'This story was deleted meanwhile.',
  BOARD_COLUMN_UNKNOWN:
    'Someone changed the columns meanwhile. The board was read again. Try once more.',
  BOARD_MOVE_FORBIDDEN: 'You cannot move this story to that column.',
  BOARD_COLUMNS_FORBIDDEN:
    'Only a Product owner or an admin can change the columns.',
  BOARD_ASSIGNEE_INVALID: 'Assign it to someone on this Project team.',
  BOARD_ASSIGN_FORBIDDEN: 'Your role cannot assign stories.',
  REQUIREMENT_ITEM_STALE:
    'Someone changed this story meanwhile. The board was read again. Try once more.',
};

export function boardErrorMessage(cause: unknown): string {
  const known = CODE_COPY[errorCode(cause)] ?? qaCodeMessage(cause);
  if (known) return known;
  if (errorStatus(cause) === 401)
    return 'Your session has ended. Sign in again.';
  return 'The change could not be saved. Try again in a moment.';
}

export function boardLoadMessage(cause: unknown): string {
  return errorStatus(cause) === 404
    ? 'This Project could not be found, or you are not in its team.'
    : 'The board could not be loaded. Try again in a moment.';
}
