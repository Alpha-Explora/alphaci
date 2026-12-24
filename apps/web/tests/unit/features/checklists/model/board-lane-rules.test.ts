import {
  boardGroupingFrom,
  boardLanes,
  isFolded,
  toggleFolded,
} from '@/features/checklists/model/board-lane-rules';
import { isUrgent } from '@/features/checklists/model/board-rules';

import { ANA, boardCard, MIGUEL, projectBoard } from '../board/board-fixtures';

const board = projectBoard({
  cards: [
    boardCard({ id: 'a', priority: 'low', assignee: ANA }),
    boardCard({ id: 'b', priority: 'urgent', requirementId: 'feature-2' }),
    boardCard({ id: 'c', assignee: MIGUEL }),
  ],
});
const lanes = (grouping: Parameters<typeof boardLanes>[2]) =>
  boardLanes(board, board.cards, grouping).map(({ name, cards }) => [
    name,
    cards.map(({ id }) => id).join(),
  ]);

describe('boardLanes', () => {
  it('goes from Urgent down and leaves out what is empty', () => {
    expect(lanes('priority')).toEqual([
      ['Urgent', 'b'],
      ['Low', 'a'],
      ['No priority', 'c'],
    ]);
  });

  it('puts the viewer first and unassigned stories last', () => {
    expect(lanes('person')).toEqual([
      ['@miguel-dev', 'c'],
      ['@ana-qa', 'a'],
      ['Nobody yet', 'b'],
    ]);
  });

  it('follows the order of the Features', () => {
    expect(lanes('feature')).toEqual([
      ['Checkout', 'a,c'],
      ['Orders', 'b'],
    ]);
  });

  it('shows only what the filters leave', () => {
    expect(boardLanes(board, [board.cards[1]], 'person')).toHaveLength(1);
  });

  it('reads a stored choice, and starts without rows', () => {
    expect(boardGroupingFrom('person')).toBe('person');
    expect(boardGroupingFrom('colour')).toBe('none');
    expect(boardGroupingFrom(null)).toBe('none');
  });
});

describe('folded columns', () => {
  it('are kept for each Project on its own', () => {
    const stored = toggleFolded('', 'dp-1', 'done');
    expect(isFolded(stored, 'dp-1', 'done')).toBe(true);
    expect(isFolded(stored, 'dp-2', 'done')).toBe(false);
    expect(isFolded(stored, 'dp-1', 'todo')).toBe(false);
    expect(toggleFolded(stored, 'dp-1', 'done')).toBe('');
  });
});

describe('isUrgent', () => {
  it('stops once QA has passed the story', () => {
    expect(isUrgent({ priority: 'urgent' }, 'in_qa')).toBe(true);
    expect(isUrgent({ priority: 'urgent' }, 'done')).toBe(false);
    expect(isUrgent({ priority: 'high' }, 'todo')).toBe(false);
  });
});
