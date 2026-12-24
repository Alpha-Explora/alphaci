import type { ProjectBoard } from '@/shared/api/contracts';

import type { BoardCard, BoardFilters } from './board-rules';
import type { Requirement } from './requirement-types';

export type BoardView = 'board' | 'list';

export const BOARD_VIEW_KEY = 'alphaci.board.view';

export function boardViewFrom(stored: string | null): BoardView {
  return stored === 'list' ? 'list' : 'board';
}

export interface BoardGroup {
  id: string;
  name: string;
  requirement: Requirement | null;
  cards: BoardCard[];
  done: number;
  total: number;
}

function byItemOrder(requirement: Requirement | null) {
  const order = new Map(
    requirement?.items.map(({ id }, index) => [id, index]) ?? [],
  );
  const at = (card: BoardCard) => order.get(card.id) ?? order.size;
  return (left: BoardCard, right: BoardCard) => at(left) - at(right);
}

function isSystem(group: BoardGroup): boolean {
  return group.requirement?.kind === 'system';
}

function doneColumnIds(board: Pick<ProjectBoard, 'columns'>): Set<string> {
  return new Set(
    board.columns.filter(({ stage }) => stage === 'done').map(({ id }) => id),
  );
}

export function boardDone(
  board: Pick<ProjectBoard, 'columns' | 'cards'>,
): string {
  const doneColumns = doneColumnIds(board);
  return doneLabel({
    done: board.cards.filter((card) => doneColumns.has(card.columnId)).length,
    total: board.cards.length,
  });
}

export function boardGroups(
  board: Pick<ProjectBoard, 'columns' | 'cards' | 'features'>,
  shown: readonly BoardCard[],
  requirements: readonly Requirement[],
  filters: BoardFilters,
): BoardGroup[] {
  const doneColumns = doneColumnIds(board);
  const filtering =
    filters.mine || filters.search.trim() !== '' || filters.featureId !== '';
  const groups = board.features.map(({ id, name }) => {
    const all = board.cards.filter((card) => card.requirementId === id);
    const requirement = requirements.find((entry) => entry.id === id) ?? null;
    return {
      id,
      name,
      requirement,
      cards: shown
        .filter((card) => card.requirementId === id)
        .sort(byItemOrder(requirement)),
      done: all.filter((card) => doneColumns.has(card.columnId)).length,
      total: all.length,
    };
  });
  const kept = groups.filter(({ cards }) => !filtering || cards.length > 0);
  return [
    ...kept.filter((group) => !isSystem(group)),
    ...kept.filter(isSystem),
  ];
}

export function doneLabel({
  done,
  total,
}: Pick<BoardGroup, 'done' | 'total'>): string {
  return total === 0
    ? 'No stories yet'
    : `${String(done)} of ${String(total)} done`;
}
