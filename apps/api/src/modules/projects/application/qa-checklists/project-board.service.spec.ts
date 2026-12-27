import type { PlatformAppRole } from '#kernel/ports/platform-admin.port';
import type { BoardColumnShape } from '../../domain/project-board.rules';
import type {
  BoardStoryRow,
  ProjectBoardRepository,
} from '../../infrastructure/project-board.repository';
import type { QaChecklistsRepository } from '../../infrastructure/qa-checklists.repository';
import {
  PROJECT_STORY_ASSIGNED_EVENT,
  ProjectBoardService,
} from './project-board.service';
import type { ProjectIterationsService } from './project-iterations.service';
import type { QaAccessService } from './qa-access.service';
import type { QaProjectContextService } from './qa-project-context.service';
import type { QaRequirementsService } from './qa-requirements.service';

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
    saveCard: jest.fn().mockResolvedValue(undefined),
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
  const requirements = { setProgress: jest.fn().mockResolvedValue({}) };
  const notifications = { record: jest.fn().mockResolvedValue(undefined) };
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
    requirements as unknown as QaRequirementsService,
    notifications,
    audit,
  );
  return { service, board, requirements, notifications, audit };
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

  it('changes Progress when a move crosses a stage', async () => {
    const { service, board, requirements } = setup({ columns: OWN_COLUMNS });
    await service.updateCard(DP, 'story-1', actor, {
      columnId: 'c-qa',
      expectedRowVersion: 3,
    });
    expect(requirements.setProgress).toHaveBeenCalledWith(
      'req-1',
      'story-1',
      actor,
      { progress: 'done', expectedRowVersion: 3 },
    );
    expect(board.saveCard).toHaveBeenCalledWith('story-1', {
      columnId: 'c-qa',
    });
  });

  it('leaves Progress alone between two columns of one stage', async () => {
    const { service, board, requirements } = setup({
      columns: OWN_COLUMNS,
      story: { progress: 'in_progress' },
    });
    await service.updateCard(DP, 'story-1', actor, { columnId: 'c-review' });
    expect(requirements.setProgress).not.toHaveBeenCalled();
    expect(board.saveCard).toHaveBeenCalledWith('story-1', {
      columnId: 'c-review',
    });
  });

  it('records a move between columns of one stage, once', async () => {
    const { service, audit } = setup({
      columns: OWN_COLUMNS,
      story: { progress: 'in_progress', column_id: 'c-build' },
    });
    await service.updateCard(DP, 'story-1', actor, { columnId: 'c-build' });
    expect(audit.recordBestEffort).not.toHaveBeenCalled();
    await service.updateCard(DP, 'story-1', actor, { columnId: 'c-review' });
    expect(audit.recordBestEffort).toHaveBeenCalledTimes(1);
    expect(audit.recordBestEffort).toHaveBeenCalledWith(
      expect.objectContaining({
        eventCode: 'project.story.moved',
        actorUserId: 'dev-1',
        metadata: expect.objectContaining({
          deliveryProjectId: DP,
          itemId: 'story-1',
          fromColumn: OWN_COLUMNS.find(({ id }) => id === 'c-build')?.name,
          toColumn: OWN_COLUMNS.find(({ id }) => id === 'c-review')?.name,
        }) as unknown,
      }),
    );
  });

  it('records who a story was given to, and nothing when it stays theirs', async () => {
    const { service, audit } = setup({
      story: { assignee_id: 'dev-1', assignee_login: 'dev' },
    });
    await service.updateCard(DP, 'story-1', actor, { assigneeId: 'dev-1' });
    expect(audit.recordBestEffort).not.toHaveBeenCalled();
    await service.updateCard(DP, 'story-1', actor, { assigneeId: null });
    expect(audit.recordBestEffort).toHaveBeenCalledWith(
      expect.objectContaining({
        eventCode: 'project.story.assigned',
        metadata: expect.objectContaining({
          fromAssignee: 'dev',
          toAssignee: null,
        }) as unknown,
      }),
    );
  });

  it('stores no column id while the default columns are in use', async () => {
    const { service, board } = setup();
    await service.updateCard(DP, 'story-1', actor, { columnId: 'in_progress' });
    expect(board.saveCard).toHaveBeenCalledWith('story-1', { columnId: null });
  });

  it.each([
    ['member', 'done', 'BOARD_MOVE_FORBIDDEN'],
    ['qa', 'in_progress', 'BOARD_MOVE_FORBIDDEN'],
    ['member', 'nowhere', 'BOARD_COLUMN_UNKNOWN'],
  ] as const)('refuses %s moving to %s', async (role, columnId, code) => {
    const { service, board, requirements } = setup({ role });
    await expect(
      service.updateCard(DP, 'story-1', actor, { columnId }),
    ).rejects.toMatchObject({ response: { code } });
    expect(requirements.setProgress).not.toHaveBeenCalled();
    expect(board.saveCard).not.toHaveBeenCalled();
  });

  it('changes nothing in a delivered version', async () => {
    const { service, board } = setup({ delivered: true });
    await expect(
      service.updateCard(DP, 'story-1', actor, { assigneeId: 'qa-1' }),
    ).rejects.toThrow('delivered');
    expect(board.saveCard).not.toHaveBeenCalled();
    const [card] = (await service.get(DP, 'dev-1')).cards;
    expect(card?.moveStages).toEqual([]);
  });

  it('assigns a teammate and tells them', async () => {
    const { service, board, notifications } = setup();
    await service.updateCard(DP, 'story-1', actor, { assigneeId: 'qa-1' });
    expect(board.saveCard).toHaveBeenCalledWith('story-1', {
      assignee: PEOPLE[1],
    });
    expect(notifications.record).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'qa-1',
        projectId: 'p-web',
        eventCode: PROJECT_STORY_ASSIGNED_EVENT,
      }),
    );
  });

  it('does not notify someone who takes a story, or clears one', async () => {
    const { service, board, notifications } = setup();
    await service.updateCard(DP, 'story-1', actor, { assigneeId: 'dev-1' });
    await service.updateCard(DP, 'story-1', actor, { assigneeId: null });
    expect(board.saveCard).toHaveBeenLastCalledWith('story-1', {
      assignee: null,
    });
    expect(notifications.record).not.toHaveBeenCalled();
  });

  it('moves and assigns in one save', async () => {
    const { service, board } = setup({ columns: OWN_COLUMNS });
    await service.updateCard(DP, 'story-1', actor, {
      columnId: 'c-build',
      assigneeId: 'qa-1',
    });
    expect(board.saveCard).toHaveBeenCalledTimes(1);
    expect(board.saveCard).toHaveBeenCalledWith('story-1', {
      columnId: 'c-build',
      assignee: PEOPLE[1],
    });
  });

  it.each([
    ['the assignee', { columnId: 'c-qa', assigneeId: 'stranger' }],
    ['the column', { columnId: 'c-done', assigneeId: 'qa-1' }],
  ])('changes nothing when %s is refused', async (_part, change) => {
    const { service, board, requirements, audit, notifications } = setup({
      columns: OWN_COLUMNS,
    });
    await expect(
      service.updateCard(DP, 'story-1', actor, change),
    ).rejects.toMatchObject({ status: expect.any(Number) as number });
    expect(requirements.setProgress).not.toHaveBeenCalled();
    expect(board.saveCard).not.toHaveBeenCalled();
    expect(audit.recordBestEffort).not.toHaveBeenCalled();
    expect(notifications.record).not.toHaveBeenCalled();
  });

  it('leaves the card alone when someone else changed the story first', async () => {
    const { service, board, requirements } = setup({ columns: OWN_COLUMNS });
    requirements.setProgress.mockRejectedValue(new Error('stale'));
    await expect(
      service.updateCard(DP, 'story-1', actor, {
        columnId: 'c-qa',
        assigneeId: 'qa-1',
      }),
    ).rejects.toThrow('stale');
    expect(board.saveCard).not.toHaveBeenCalled();
  });

  it('refuses an assignee outside the Project team', async () => {
    const { service } = setup();
    await expect(
      service.updateCard(DP, 'story-1', actor, { assigneeId: 'stranger' }),
    ).rejects.toMatchObject({ response: { code: 'BOARD_ASSIGNEE_INVALID' } });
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
