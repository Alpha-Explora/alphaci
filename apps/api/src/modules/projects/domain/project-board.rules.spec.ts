import {
  BOARD_MAX_COLUMNS,
  columnOf,
  columnsProblem,
  DEFAULT_BOARD_COLUMNS,
  moveStages,
  placeCard,
  sortColumns,
  storyQaResult,
  storyStage,
  type BoardColumnDraft,
  type StoryState,
} from './project-board.rules';

const story = (over: Partial<StoryState> = {}): StoryState => ({
  progress: 'done',
  verification: 'pending',
  accepted: false,
  ...over,
});

const defaults = (): BoardColumnDraft[] =>
  DEFAULT_BOARD_COLUMNS.map((column) => ({ ...column }));

describe('where a story sits', () => {
  it.each([
    [story({ progress: 'todo', verification: null }), 'todo', null],
    [story({ progress: 'in_progress' }), 'in_progress', null],
    [story({ verification: null }), 'in_qa', null],
    [story(), 'in_qa', null],
    [story({ verification: 'passed' }), 'done', 'passed'],
    [story({ verification: 'passed', accepted: true }), 'done', 'accepted'],
    [
      story({ progress: 'in_progress', verification: 'failed' }),
      'in_progress',
      'failed',
    ],
    [story({ verification: 'blocked' }), 'in_qa', 'failed'],
    [
      story({ progress: 'in_progress', verification: 'passed' }),
      'in_progress',
      null,
    ],
  ])('%j is in %s with QA result %s', (state, stage, result) => {
    expect(storyStage(state)).toBe(stage);
    expect(storyQaResult(state)).toBe(result);
  });

  it('falls back to the first column of the stage', () => {
    const columns = [
      ...DEFAULT_BOARD_COLUMNS,
      { id: 'review', stage: 'in_progress', name: 'Review', color: 'violet' },
    ] as const;
    expect(columnOf(columns, 'in_progress', 'review').id).toBe('review');
    expect(columnOf(columns, 'in_progress', 'in_qa').id).toBe('in_progress');
    expect(columnOf(columns, 'todo', null).id).toBe('todo');
  });
});

describe('who can move a story', () => {
  const open = ['todo', 'in_progress', 'in_qa'];

  it.each(['member', 'lead', 'admin'] as const)(
    '%s moves work up to In QA, never into Done',
    (role) => {
      expect(moveStages(role, 'todo', true)).toEqual(open);
      expect(moveStages(role, 'in_qa', true)).toEqual(open);
    },
  );

  it('QA only sorts its own columns', () => {
    expect(moveStages('qa', 'in_progress', true)).toEqual([]);
    expect(moveStages('qa', 'in_qa', true)).toEqual(['in_qa']);
    expect(moveStages('qa', 'done', true)).toEqual(['done']);
  });

  it('a finished story stays in Done, and a Developer leaves it there', () => {
    expect(moveStages('lead', 'done', true)).toEqual(['done']);
    expect(moveStages('member', 'done', true)).toEqual([]);
  });

  it('nothing moves once the version is delivered', () => {
    expect(moveStages('admin', 'todo', false)).toEqual([]);
  });
});

describe('changing the columns', () => {
  it('accepts a renamed, an added and a removed column', () => {
    const drafts = defaults();
    drafts[1] = { stage: 'in_progress', name: 'Building', color: 'teal' };
    drafts[0] = { ...drafts[0]!, name: 'Backlog' };
    expect(columnsProblem(drafts, DEFAULT_BOARD_COLUMNS)).toBeNull();
  });

  it.each([
    [
      'BOARD_COLUMNS_LIMIT',
      () =>
        Array.from({ length: BOARD_MAX_COLUMNS + 1 }, (_, index) => ({
          stage: 'todo' as const,
          name: `Column ${String(index)}`,
          color: 'neutral' as const,
        })),
    ],
    ['BOARD_STAGE_EMPTY', () => defaults().slice(0, 3)],
    [
      'BOARD_COLUMN_NAME_INVALID',
      () => defaults().map((d) => ({ ...d, name: ' ' })),
    ],
    [
      'BOARD_COLUMN_NAME_TAKEN',
      () =>
        defaults().map((d, i) =>
          i === 1 ? { ...d, name: ' TO DO ' } : { ...d },
        ),
    ],
    [
      'BOARD_COLUMN_UNKNOWN',
      () => defaults().map((d) => ({ ...d, id: `${d.id ?? ''}-gone` })),
    ],
    [
      'BOARD_COLUMN_STAGE_FIXED',
      () => [
        ...defaults().map((d) =>
          d.id === 'todo' ? { ...d, stage: 'in_qa' as const } : d,
        ),
        { stage: 'todo' as const, name: 'New', color: 'red' as const },
      ],
    ],
  ])('refuses %s', (problem, drafts) => {
    expect(columnsProblem(drafts(), DEFAULT_BOARD_COLUMNS)).toBe(problem);
  });

  it('keeps the stages in order whatever order was sent', () => {
    expect(
      sortColumns([...defaults()].reverse()).map((column) => column.stage),
    ).toEqual(['todo', 'in_progress', 'in_qa', 'done']);
  });

  it('keeps cards where they are, moves the ones from a removed column', () => {
    const next: BoardColumnDraft[] = [
      { id: 'a', stage: 'in_progress', name: 'New first', color: 'blue' },
      { id: 'b', stage: 'in_progress', name: 'Building', color: 'blue' },
      { id: 'c', stage: 'in_qa', name: 'Testing', color: 'blue' },
    ];
    const card = (columnId: string) => ({
      columnId,
      stage: 'in_progress' as const,
    });
    expect(placeCard(card('b'), next, [])).toBe(1);
    expect(
      placeCard(card('gone'), next, [
        { fromColumnId: 'gone', toColumnId: 'b' },
      ]),
    ).toBe(1);
    expect(
      placeCard(card('gone'), next, [
        { fromColumnId: 'gone', toColumnId: 'c' },
      ]),
    ).toBe(0);
    expect(placeCard(card('gone'), next, [])).toBe(0);
  });
});
