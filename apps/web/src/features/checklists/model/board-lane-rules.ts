import type {
  BacklogPriority,
  BoardCard,
  ProjectBoard,
} from '@/shared/api/contracts';

import { priorityLabel } from './backlog-schedule-rules';
import { personLabel } from './board-rules';

export type BoardGrouping = 'none' | 'priority' | 'person' | 'feature';

export const BOARD_GROUPING_KEY = 'alphaci.board.group';

export const BOARD_GROUPINGS: ReadonlyArray<{
  id: BoardGrouping;
  label: string;
}> = [
  { id: 'none', label: 'Nothing' },
  { id: 'priority', label: 'Priority' },
  { id: 'person', label: 'Person' },
  { id: 'feature', label: 'Feature' },
];

export function boardGroupingFrom(stored: string | null): BoardGrouping {
  return BOARD_GROUPINGS.find(({ id }) => id === stored)?.id ?? 'none';
}

export interface BoardLane {
  id: string;
  name: string;
  cards: BoardCard[];
}

const PRIORITIES: ReadonlyArray<BacklogPriority> = [
  'urgent',
  'high',
  'medium',
  'low',
];

type Grouped = Pick<ProjectBoard, 'cards' | 'features' | 'viewerId'>;

function priorityLanes(): Array<Omit<BoardLane, 'cards'>> {
  return [
    ...PRIORITIES.map((id) => ({ id, name: priorityLabel(id) })),
    { id: '', name: 'No priority' },
  ];
}

function personLanes(board: Grouped): Array<Omit<BoardLane, 'cards'>> {
  const assignees = board.cards.flatMap(({ assignee }) =>
    assignee ? [assignee] : [],
  );
  const people = new Map(
    assignees.map((person) => [person.id, personLabel(person, assignees)]),
  );
  const viewerFirst = (id: string) => (id === board.viewerId ? 0 : 1);
  const lanes = [...people]
    .map(([id, name]) => ({ id, name }))
    .sort(
      (left, right) =>
        viewerFirst(left.id) - viewerFirst(right.id) ||
        left.name.localeCompare(right.name),
    );
  return [...lanes, { id: '', name: 'Nobody yet' }];
}

function laneIdOf(card: BoardCard, grouping: BoardGrouping): string {
  if (grouping === 'priority') return card.priority ?? '';
  if (grouping === 'person') return card.assignee?.id ?? '';
  return card.requirementId;
}

function laneNames(board: Grouped, grouping: BoardGrouping) {
  if (grouping === 'priority') return priorityLanes();
  return grouping === 'person' ? personLanes(board) : board.features;
}

export function boardLanes(
  board: Grouped,
  shown: readonly BoardCard[],
  grouping: BoardGrouping,
): BoardLane[] {
  return laneNames(board, grouping)
    .map(({ id, name }) => ({
      id,
      name,
      cards: shown.filter((card) => laneIdOf(card, grouping) === id),
    }))
    .filter(({ cards }) => cards.length > 0);
}

export const FOLDED_COLUMNS_KEY = 'alphaci.board.folded';

function foldedKeys(stored: string): string[] {
  return stored.split(',').filter(Boolean);
}

export function isFolded(
  stored: string,
  projectId: string,
  columnId: string,
): boolean {
  return foldedKeys(stored).includes(`${projectId}:${columnId}`);
}

export function toggleFolded(
  stored: string,
  projectId: string,
  columnId: string,
): string {
  const key = `${projectId}:${columnId}`;
  const keys = foldedKeys(stored);
  return (
    keys.includes(key) ? keys.filter((entry) => entry !== key) : [...keys, key]
  ).join(',');
}
