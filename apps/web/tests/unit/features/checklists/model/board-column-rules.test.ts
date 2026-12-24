import {
  addColumn,
  BOARD_MAX_COLUMNS,
  columnsDraftOf,
  columnsDraftProblem,
  columnsRequest,
  editColumn,
  moveColumn,
  moveTargets,
  removeColumn,
  sendRemovedTo,
  stageColumns,
} from '@/features/checklists/model/board-column-rules';

import { projectBoard } from '../board/board-fixtures';

const start = columnsDraftOf(projectBoard().columns);
const withReview = editColumn(
  addColumn(start, 'in_progress', 'new-1'),
  'new-1',
  { name: ' Code review ', color: 'violet' },
);

describe('editing the columns', () => {
  it('adds a column at the end of its stage', () => {
    expect(
      stageColumns(withReview, 'in_progress').map(({ name }) => name),
    ).toEqual(['In progress', ' Code review ']);
    expect(columnsRequest(withReview)).toEqual({
      columns: [
        { id: 'todo', stage: 'todo', name: 'To do', color: 'neutral' },
        {
          id: 'in_progress',
          stage: 'in_progress',
          name: 'In progress',
          color: 'blue',
        },
        { stage: 'in_progress', name: 'Code review', color: 'violet' },
        { id: 'in_qa', stage: 'in_qa', name: 'In QA', color: 'amber' },
        { id: 'done', stage: 'done', name: 'Done', color: 'green' },
      ],
      moves: [],
    });
  });

  it('stops at the limit', () => {
    let draft = start;
    for (let index = 0; index < 20; index += 1)
      draft = addColumn(draft, 'todo', `new-${String(index)}`);
    expect(draft.columns).toHaveLength(BOARD_MAX_COLUMNS);
  });

  it('reorders inside a stage only', () => {
    const moved = moveColumn(withReview, 'new-1', -1);
    expect(stageColumns(moved, 'in_progress').map(({ key }) => key)).toEqual([
      'new-1',
      'in_progress',
    ]);
    expect(moveColumn(moved, 'new-1', -1)).toBe(moved);
    expect(moveColumn(start, 'todo', 1)).toBe(start);
    expect(moveColumn(start, 'missing', 1)).toBe(start);
  });

  it('asks for a name, and for different names', () => {
    expect(columnsDraftProblem(start)).toBeNull();
    expect(columnsDraftProblem(addColumn(start, 'todo', 'n'))).toMatch(
      /Give every column a name/,
    );
    expect(
      columnsDraftProblem(editColumn(start, 'todo', { name: ' done ' })),
    ).toMatch(/same name/);
  });
});

describe('deleting a column', () => {
  const stored = columnsDraftOf([
    ...projectBoard().columns,
    { id: 'review', stage: 'in_progress', name: 'Review', color: 'violet' },
    { id: 'pairing', stage: 'in_progress', name: 'Pairing', color: 'teal' },
  ]);

  it('keeps the last column of a stage', () => {
    expect(removeColumn(start, 'todo')).toBe(start);
    expect(removeColumn(start, 'missing')).toBe(start);
  });

  it('sends the cards to a column that stays', () => {
    const removed = sendRemovedTo(
      removeColumn(stored, 'review'),
      'review',
      'pairing',
    );
    expect(moveTargets(removed, 'in_progress').map(({ id }) => id)).toEqual([
      'in_progress',
      'pairing',
    ]);
    expect(columnsRequest(removed).moves).toEqual([
      { fromColumnId: 'review', toColumnId: 'pairing' },
    ]);
  });

  it('follows on when the receiving column is deleted too', () => {
    const both = removeColumn(
      sendRemovedTo(removeColumn(stored, 'review'), 'review', 'pairing'),
      'pairing',
    );
    expect(columnsRequest(both).moves).toEqual([
      { fromColumnId: 'review', toColumnId: 'in_progress' },
      { fromColumnId: 'pairing', toColumnId: 'in_progress' },
    ]);
  });

  it('forgets a column that was never saved', () => {
    const undone = removeColumn(withReview, 'new-1');
    expect(undone.removed).toEqual([]);
    expect(undone.columns).toEqual(start.columns);
  });
});
