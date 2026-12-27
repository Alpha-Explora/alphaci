import type { PlatformAppRole } from '#kernel/ports/platform-admin.port';
import type { BoardColumnShape } from '../../domain/project-board.rules';
import type {
  BoardStoryRow,
  ProjectBoardRepository,
} from '../../infrastructure/project-board.repository';
import type { QaChecklistsRepository } from '../../infrastructure/qa-checklists.repository';
import { ProjectBoardService } from './project-board.service';
import type { ProjectIterationsService } from './project-iterations.service';
import type { QaAccessService } from './qa-access.service';
import type { QaProjectContextService } from './qa-project-context.service';
import type { StoryUpdateService } from './story-update.service';

const DP = 'dp-1';
const PEOPLE = [
  { id: 'dev-1', login: 'dev' },
  { id: 'qa-1', login: 'qa' },
];
const OWN_COLUMNS: BoardColumnShape[] = [
  { id: 'c-todo', stage: 'todo', name: 'Backlog', color: 'neutral' },
  { id: 'c-build', stage: 'in_progress', name: 'Building', color: 'blue' },
  { id: 'c-review', stage: 'in_progress', name: 'Review', color: 'violet' },
  { id: 'c-qa', stage: 'in_qa', name: 'Testing', color: 'amber' },
  { id: 'c-done', stage: 'done', name: 'Done', color: 'green' },
];

const storyRow = (over: Partial<BoardStoryRow> = {}): BoardStoryRow => ({
  id: 'story-1',
  requirement_id: 'req-1',
  requirement_name: 'Saved cards',
  title: 'Pay with a saved card',
  acceptance_criteria: null,
  progress: 'todo',
  row_version: 3,
  due_date: '2027-01-08',
  priority: 'high',
  column_id: null,
  assignee_id: null,
  assignee_login: null,
  verification: null,
  accepted: false,
  test_case_count: 2,
  ...over,
});

function setup(
  options: {
    role?: PlatformAppRole;
    columns?: BoardColumnShape[];
    story?: Partial<BoardStoryRow>;
    delivered?: boolean;
  } = {},
) {
  const role = options.role ?? 'member';
  const board = {
    listColumns: jest.fn().mockResolvedValue(options.columns ?? []),
    listStories: jest.fn().mockResolvedValue([storyRow(options.story)]),
    saveColumns: jest.fn().mockResolvedValue(true),
  };
  const iteration = {
    id: 'it-1',
    number: 1,
    status: options.delivered ? 'delivered' : 'active',
  };
  const iterations = {
    ensureActiveIteration: jest.fn().mockResolvedValue(iteration),
    toRef: jest.fn().mockReturnValue({ ...iteration, versionLabel: 'v1.0.0' }),
    assertWritable: jest.fn(() => {
      if (options.delivered) throw new Error('delivered');
    }),
  };
  const stories = { update: jest.fn().mockResolvedValue({}) };
  const audit = { recordBestEffort: jest.fn().mockResolvedValue(undefined) };
  const service = new ProjectBoardService(
    board as unknown as ProjectBoardRepository,
    {
      listByIteration: jest
        .fn()
        .mockResolvedValue([{ id: 'req-1', name: 'Saved cards' }]),
    } as unknown as QaChecklistsRepository,
    {
      requireProject: jest.fn().mockResolvedValue({
        deliveryProjectId: DP,
        groupId: 'group-1',
        name: 'Checkout',
        repositories: [],
      }),
      anchorProjectId: jest.fn().mockResolvedValue('p-web'),
    } as unknown as QaProjectContextService,
    {
      findAppRole: jest.fn().mockResolvedValue(role),
      canManage: jest
        .fn()
        .mockResolvedValue(role === 'lead' || role === 'admin'),
      listWorkspaceMembers: jest.fn().mockResolvedValue(PEOPLE),
    } as unknown as QaAccessService,
    iterations as unknown as ProjectIterationsService,
    stories as unknown as StoryUpdateService,
    audit,
  );
  return { service, board, stories, audit };
}

const actor = { userId: 'dev-1', userLogin: 'dev' };

describe('ProjectBoardService', () => {
  it('shows the four default columns until a Project has its own', async () => {
    const { service } = setup();
    const result = await service.get(DP, 'dev-1');
    expect(result.columns.map(({ name }) => name)).toEqual([
      'To do',
      'In progress',
      'In QA',
      'Done',
    ]);
    expect(result.cards[0]).toMatchObject({
      columnId: 'todo',
      featureName: 'Saved cards',
      dueDate: '2027-01-08',
      testCaseCount: 2,
      moveStages: ['todo', 'in_progress', 'in_qa'],
    });
    expect(result.permissions).toEqual({ canManage: false, canAssign: true });
  });

  it('returns a story QA failed to the first In progress column', async () => {
    const { service } = setup({
      columns: OWN_COLUMNS,
      story: {
        progress: 'in_progress',
        verification: 'failed',
        column_id: 'c-qa',
      },
    });
    const [card] = (await service.get(DP, 'dev-1')).cards;
    expect(card).toMatchObject({ columnId: 'c-build', qaResult: 'failed' });
  });

  it('hands a card change to the story update, with the version on the board', async () => {
    const { service, stories } = setup({ columns: OWN_COLUMNS });
    const board = await service.updateCard(DP, 'story-1', actor, {
      columnId: 'c-qa',
      assigneeId: 'qa-1',
    });
    expect(stories.update).toHaveBeenCalledWith('req-1', 'story-1', actor, {
      columnId: 'c-qa',
      assigneeId: 'qa-1',
      expectedRowVersion: 3,
    });
    expect(board.cards).toHaveLength(1);
  });

  it('answers 404 for a story that left the board', async () => {
    const { service, stories } = setup();
    await expect(
      service.updateCard(DP, 'gone', actor, { assigneeId: null }),
    ).rejects.toMatchObject({ response: { code: 'BOARD_CARD_NOT_FOUND' } });
    expect(stories.update).not.toHaveBeenCalled();
  });

  it('offers no moves in a delivered version', async () => {
    const { service } = setup({ delivered: true });
    const [card] = (await service.get(DP, 'dev-1')).cards;
    expect(card?.moveStages).toEqual([]);
  });

  it.each(['member', 'qa'] as const)(
    'does not let %s change the columns',
    async (role) => {
      const { service, board } = setup({ role });
      await expect(
        service.saveColumns(DP, 'dev-1', { columns: [] }),
      ).rejects.toMatchObject({
        response: { code: 'BOARD_COLUMNS_FORBIDDEN' },
      });
      expect(board.saveColumns).not.toHaveBeenCalled();
    },
  );

  it('saves a Product owner columns, pins every card, and records it', async () => {
    const { service, board, audit } = setup({
      role: 'lead',
      columns: OWN_COLUMNS,
      story: { progress: 'in_progress', column_id: 'c-review' },
    });
    await service.saveColumns(DP, 'lead-1', {
      columns: OWN_COLUMNS.filter(({ id }) => id !== 'c-review').map((c) => ({
        ...c,
        name: ` ${c.name} `,
      })),
      moves: [{ fromColumnId: 'c-review', toColumnId: 'c-build' }],
    });
    expect(board.saveColumns).toHaveBeenCalledWith(
      expect.objectContaining({
        storedIds: OWN_COLUMNS.map(({ id }) => id),
        placements: [{ itemId: 'story-1', columnIndex: 1 }],
      }),
    );
    expect(audit.recordBestEffort).toHaveBeenCalledWith(
      expect.objectContaining({
        metadata: {
          deliveryProjectId: DP,
          columns: ['Backlog', 'Building', 'Testing', 'Done'],
        },
      }),
    );
  });

  it('asks for a reload when someone else changed the columns', async () => {
    const { service, board } = setup({ role: 'admin', columns: OWN_COLUMNS });
    board.saveColumns.mockResolvedValue(false);
    await expect(
      service.saveColumns(DP, 'admin-1', { columns: OWN_COLUMNS }),
    ).rejects.toMatchObject({ response: { code: 'BOARD_COLUMN_UNKNOWN' } });
  });
});
