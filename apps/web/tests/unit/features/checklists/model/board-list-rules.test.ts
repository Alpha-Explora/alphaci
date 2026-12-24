import {
  boardGroups,
  boardViewFrom,
  doneLabel,
} from '@/features/checklists/model/board-list-rules';
import { NO_BOARD_FILTERS } from '@/features/checklists/model/board-rules';

import {
  boardCard,
  projectBoard,
  requirementFor,
} from '../board/board-fixtures';

const board = projectBoard({
  cards: [
    boardCard({ id: 'late', title: 'Second in the Feature' }),
    boardCard({ id: 'early', title: 'First in the Feature', columnId: 'done' }),
  ],
  features: [
    { id: 'feature-3', name: 'Baseline' },
    { id: 'feature-1', name: 'Checkout' },
    { id: 'feature-2', name: 'Orders' },
  ],
});
const requirements = [
  requirementFor('feature-1', 'Checkout', ['early', 'late']),
  { ...requirementFor('feature-3', 'Baseline', []), kind: 'system' as const },
];

describe('boardGroups', () => {
  it('lists every Feature, system requirements last, stories in their own order', () => {
    const groups = boardGroups(
      board,
      board.cards,
      requirements,
      NO_BOARD_FILTERS,
    );
    expect(groups.map(({ name }) => name)).toEqual([
      'Checkout',
      'Orders',
      'Baseline',
    ]);
    expect(groups[0].cards.map(({ id }) => id)).toEqual(['early', 'late']);
    expect(groups.map(doneLabel)).toEqual([
      '1 of 2 done',
      'No stories yet',
      'No stories yet',
    ]);
  });

  it('drops what a filter empties and still counts the whole Feature', () => {
    const groups = boardGroups(board, [board.cards[0]], requirements, {
      ...NO_BOARD_FILTERS,
      search: 'second',
    });
    expect(groups.map(({ name }) => name)).toEqual(['Checkout']);
    expect(groups[0]).toMatchObject({ done: 1, total: 2 });
  });

  it('still shows a Feature whose details have not loaded', () => {
    const [group] = boardGroups(
      board,
      board.cards,
      [],
      NO_BOARD_FILTERS,
    ).filter(({ id }) => id === 'feature-1');
    expect(group.requirement).toBeNull();
    expect(group.cards).toHaveLength(2);
  });
});

describe('boardViewFrom', () => {
  it('opens as a board unless the list was chosen', () => {
    expect(boardViewFrom('list')).toBe('list');
    expect(boardViewFrom(null)).toBe('board');
    expect(boardViewFrom('grid')).toBe('board');
  });
});
