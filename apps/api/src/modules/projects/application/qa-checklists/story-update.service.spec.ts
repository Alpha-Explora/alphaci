import type { PlatformAppRole } from '#kernel/ports/platform-admin.port';
import {
  deliveredIterationRow,
  fakeIterations,
  iterationRow,
} from '../../__fixtures__/project-iterations';
import type { BoardColumnShape } from '../../domain/project-board.rules';
import type {
  BoardStoryRow,
  ProjectBoardRepository,
} from '../../infrastructure/project-board.repository';
import type {
  QaChecklistItemRow,
  QaChecklistRow,
  QaChecklistsRepository,
} from '../../infrastructure/qa-checklists.repository';
import type { QaProjectRunsRepository } from '../../infrastructure/qa-project-runs.repository';
import type {
  QaRequirementsRepository,
  StoryWrite,
} from '../../infrastructure/qa-requirements.repository';
import type { QaRunsRepository } from '../../infrastructure/qa-runs.repository';
import type { QaTestCasesRepository } from '../../infrastructure/qa-test-cases.repository';
import type { QaAccessService } from './qa-access.service';
import type { QaProjectContextService } from './qa-project-context.service';
import { ReadyForQaNotifier } from './ready-for-qa.notifier';
import { StoryCardEvents } from './story-card.events';
import { StoryCardPlanner } from './story-card.planner';
import { StoryUpdateService } from './story-update.service';

const DP = 'dp-1';
const actor = { userId: 'dev-1', userLogin: 'dev' };
const PEOPLE = [
  { id: 'dev-1', login: 'dev' },
  { id: 'qa-1', login: 'qa' },
];
const COLUMNS: BoardColumnShape[] = [
  { id: 'c-todo', stage: 'todo', name: 'Backlog', color: 'neutral' },
  { id: 'c-build', stage: 'in_progress', name: 'Building', color: 'blue' },
  { id: 'c-review', stage: 'in_progress', name: 'Review', color: 'violet' },
  { id: 'c-qa', stage: 'in_qa', name: 'Testing', color: 'amber' },
  { id: 'c-done', stage: 'done', name: 'Done', color: 'green' },
];

const requirementRow = (over: Partial<QaChecklistRow> = {}): QaChecklistRow =>
  ({
    id: 'req-1',
    workspace_id: 'group-1',
    name: 'Checkout',
    delivery_project_id: DP,
    iteration_id: 'it-1',
    archived_at: null,
    ...over,
  }) as QaChecklistRow;

const itemRow = (over: Partial<QaChecklistItemRow> = {}): QaChecklistItemRow =>
  ({
    id: 'item-1',
    checklist_id: 'req-1',
    position: 0,
    title: 'Pay by card',
    acceptance_criteria: 'Receipt shown',
    verification_type: 'manual',
    test_identifier: null,
    progress: 'todo',
    progress_by: null,
    progress_by_login: null,
    progress_at: null,
    row_version: 3,
    due_date: null,
    priority: null,
    ...over,
  }) as QaChecklistItemRow;

function setup({
  role = 'lead',
  member = true,
  row = requirementRow(),
  item = itemRow(),
  card = {},
  columns = COLUMNS,
  delivered = false,
}: {
  role?: PlatformAppRole;
  member?: boolean;
  row?: QaChecklistRow;
  item?: QaChecklistItemRow;
  card?: Partial<BoardStoryRow>;
  columns?: BoardColumnShape[];
  delivered?: boolean;
} = {}) {
  const requirements = {
    findItem: jest.fn().mockResolvedValue(item),
    updateStory: jest.fn(
      (
        _feature: string,
        _item: string,
        version: number | null,
        w: StoryWrite,
      ) =>
        Promise.resolve(
          version !== null && version !== item.row_version
            ? null
            : {
                ...item,
                title: w.text?.title ?? item.title,
                progress: w.progress ?? item.progress,
                due_date: w.schedule?.dueDate ?? item.due_date,
                priority: w.schedule?.priority ?? item.priority,
              },
        ),
    ),
  };
  const access = {
    findAppRole: jest.fn().mockResolvedValue(role),
    canAccessProject: jest.fn().mockResolvedValue(member),
    canManage: jest.fn().mockResolvedValue(role === 'lead' || role === 'admin'),
    listWorkspaceMembers: jest.fn().mockResolvedValue(PEOPLE),
    listWorkspaceQaIds: jest.fn().mockResolvedValue(['qa-1', 'dev-1']),
    filterProjectRecipients: jest.fn((_w: string, _p: string, ids: string[]) =>
      Promise.resolve(ids),
    ),
  } as unknown as QaAccessService;
  const context = {
    findProject: jest.fn().mockResolvedValue({
      deliveryProjectId: DP,
      groupId: 'group-1',
      name: 'Shop',
      repositories: [],
    }),
    anchorProjectId: jest.fn().mockResolvedValue('p-web'),
  };
  const projectRuns = {
    findReturnedOpenRunItems: jest.fn().mockResolvedValue([]),
  };
  const runs = { requestRetest: jest.fn().mockResolvedValue({ id: 'ri-1' }) };
  const audit = { recordBestEffort: jest.fn().mockResolvedValue(undefined) };
  const notifications = { record: jest.fn().mockResolvedValue(undefined) };
  const board = {
    listColumns: jest.fn().mockResolvedValue(columns),
    listStories: jest.fn().mockResolvedValue([
      {
        id: item.id,
        title: item.title,
        progress: item.progress,
        verification: null,
        accepted: false,
        column_id: null,
        assignee_id: null,
        assignee_login: null,
        ...card,
      },
    ]),
  };
  const projectContext = context as unknown as QaProjectContextService;
  const service = new StoryUpdateService(
    {
      findById: jest.fn().mockResolvedValue(row),
    } as unknown as QaChecklistsRepository,
    requirements as unknown as QaRequirementsRepository,
    {
      listByItemIds: jest.fn().mockResolvedValue(new Map()),
    } as unknown as QaTestCasesRepository,
    access,
    fakeIterations(delivered ? deliveredIterationRow() : iterationRow())
      .service,
    new StoryCardPlanner(board as unknown as ProjectBoardRepository, access),
    new StoryCardEvents(projectContext, audit, notifications),
    new ReadyForQaNotifier(
      projectRuns as unknown as QaProjectRunsRepository,
      runs as unknown as QaRunsRepository,
      access,
      projectContext,
      notifications,
    ),
    audit,
  );
  const update = (dto: Parameters<StoryUpdateService['update']>[3]) =>
    service.update('req-1', 'item-1', actor, dto);
  const written = () => requirements.updateStory.mock.calls[0]?.[3];
  return {
    update,
    written,
    requirements,
    context,
    projectRuns,
    runs,
    audit,
    notifications,
  };
}

const code = (value: string) => ({ response: { code: value } });

describe('StoryUpdateService', () => {
  it('saves text, dates, column and assignee together, in one write', async () => {
    const story = setup();
    const { item } = await story.update({
      expectedRowVersion: 3,
      title: '  Pay with a saved card ',
      dueDate: '2027-01-08',
      priority: 'high',
      columnId: 'c-build',
      assigneeId: 'qa-1',
    });

    expect(story.requirements.updateStory).toHaveBeenCalledTimes(1);
    expect(story.requirements.updateStory).toHaveBeenCalledWith(
      'req-1',
      'item-1',
      3,
      {
        text: { title: 'Pay with a saved card' },
        schedule: { dueDate: '2027-01-08', priority: 'high' },
        progress: 'in_progress',
        progressBy: { id: 'dev-1', login: 'dev' },
        card: { columnId: 'c-build', assignee: PEOPLE[1] },
      },
    );
    expect(item).toMatchObject({
      title: 'Pay with a saved card',
      dueDate: '2027-01-08',
      priority: 'high',
      progress: 'in_progress',
    });
    expect(
      story.audit.recordBestEffort.mock.calls.map(
        ([event]: [{ eventCode: string }]) => event.eventCode,
      ),
    ).toEqual([
      'qa.requirement.updated',
      'qa.requirement.updated',
      'qa.requirement.progress_changed',
      'project.story.assigned',
    ]);
  });

  it.each([
    ['STORY_UPDATE_EMPTY', {}],
    ['STORY_UPDATE_EMPTY', { expectedRowVersion: 3 }],
    ['STORY_VERSION_REQUIRED', { title: 'New' }],
    ['STORY_VERSION_REQUIRED', { progress: 'done' as const }],
    [
      'STORY_PROGRESS_AND_COLUMN',
      { progress: 'done' as const, columnId: 'c-qa', expectedRowVersion: 3 },
    ],
    ['ITEM_SCHEDULE_DATE_INVALID', { dueDate: '2026-02-30' }],
    ['STORY_TITLE_BLANK', { title: '  ', expectedRowVersion: 3 }],
  ])('answers %s for %j and writes nothing', async (expected, dto) => {
    const story = setup();
    await expect(story.update(dto)).rejects.toMatchObject(code(expected));
    expect(story.requirements.updateStory).not.toHaveBeenCalled();
  });

  it.each([
    [
      'member',
      { title: 'New', expectedRowVersion: 3 },
      'REQUIREMENT_MANAGE_FORBIDDEN',
    ],
    ['qa', { priority: 'low' as const }, 'REQUIREMENT_MANAGE_FORBIDDEN'],
    [
      'qa',
      { progress: 'done' as const, expectedRowVersion: 3 },
      'PROGRESS_FORBIDDEN',
    ],
    ['member', { columnId: 'c-done' }, 'BOARD_MOVE_FORBIDDEN'],
    ['qa', { columnId: 'c-build' }, 'BOARD_MOVE_FORBIDDEN'],
    ['member', { columnId: 'nowhere' }, 'BOARD_COLUMN_UNKNOWN'],
    ['member', { assigneeId: 'stranger' }, 'BOARD_ASSIGNEE_INVALID'],
    [
      'member',
      { columnId: 'c-qa', assigneeId: 'stranger' },
      'BOARD_ASSIGNEE_INVALID',
    ],
    [
      'member',
      { columnId: 'c-qa', title: 'New', expectedRowVersion: 3 },
      'REQUIREMENT_MANAGE_FORBIDDEN',
    ],
  ] as const)(
    'refuses %s sending %j and writes nothing',
    async (role, dto, expected) => {
      const story = setup({ role });
      await expect(story.update(dto)).rejects.toMatchObject(code(expected));
      expect(story.requirements.updateStory).not.toHaveBeenCalled();
      expect(story.audit.recordBestEffort).not.toHaveBeenCalled();
      expect(story.notifications.record).not.toHaveBeenCalled();
    },
  );

  it('hides a story of a Project the caller cannot open', async () => {
    const story = setup({ member: false });
    await expect(story.update({ priority: 'low' })).rejects.toMatchObject({
      status: 404,
    });
  });

  it('refuses a delivered version, an archived Feature and a stale story', async () => {
    const change = { title: 'New', expectedRowVersion: 3 };
    await expect(
      setup({ delivered: true }).update(change),
    ).rejects.toMatchObject(code('ITERATION_DELIVERED'));
    await expect(
      setup({
        row: requirementRow({ archived_at: '2026-10-01T00:00:00.000Z' }),
      }).update(change),
    ).rejects.toMatchObject(code('REQUIREMENT_ARCHIVED'));
    const stale = setup();
    await expect(
      stale.update({ ...change, expectedRowVersion: 2 }),
    ).rejects.toMatchObject(code('REQUIREMENT_ITEM_STALE'));
    expect(stale.audit.recordBestEffort).not.toHaveBeenCalled();
  });

  describe('due date and priority', () => {
    it('sets only what is sent, without a row version', async () => {
      const story = setup();
      await story.update({ dueDate: '2026-11-14' });
      expect(story.requirements.updateStory).toHaveBeenCalledWith(
        'req-1',
        'item-1',
        null,
        expect.objectContaining({
          text: null,
          schedule: { dueDate: '2026-11-14' },
          progress: null,
          card: null,
        }),
      );
      expect(story.audit.recordBestEffort).toHaveBeenCalledWith(
        expect.objectContaining({
          metadata: expect.objectContaining({
            change: 'scheduled',
            itemId: 'item-1',
            dueDate: '2026-11-14',
          }) as unknown,
        }),
      );
    });

    it('clears with null', async () => {
      const story = setup();
      await story.update({ dueDate: null, priority: null });
      expect(story.written()?.schedule).toEqual({
        dueDate: null,
        priority: null,
      });
    });
  });

  describe('progress', () => {
    it.each(['member', 'lead', 'admin'] as const)(
      '%s may set it',
      async (role) => {
        const story = setup({ role });
        const result = await story.update({
          progress: 'in_progress',
          expectedRowVersion: 3,
        });
        expect(result.item.progress).toBe('in_progress');
        expect(result.readyForQaNotified).toBe(false);
        expect(story.notifications.record).not.toHaveBeenCalled();
      },
    );

    it('done asks for a retest and tells QA, never the person who did it', async () => {
      const story = setup({ role: 'member' });
      story.projectRuns.findReturnedOpenRunItems.mockResolvedValue([
        { id: 'ri-1', run_id: 'run-1', verified_by: 'qa-9' },
      ]);
      const result = await story.update({
        progress: 'done',
        expectedRowVersion: 3,
        note: 'fixed it',
      });
      expect(story.runs.requestRetest).toHaveBeenCalledWith(
        'run-1',
        'ri-1',
        { id: 'dev-1', login: 'dev' },
        'fixed it',
      );
      expect(result.readyForQaNotified).toBe(true);
      expect(
        story.notifications.record.mock.calls
          .map(([event]: [{ userId: string }]) => event.userId)
          .sort(),
      ).toEqual(['qa-1', 'qa-9']);
      expect(story.notifications.record).toHaveBeenCalledWith(
        expect.objectContaining({
          projectId: 'p-web',
          eventCode: 'qa.item.retest_requested',
          title: 'Ready for QA: "Pay by card"',
          body: 'Checkout in Shop. fixed it',
        }),
      );
    });

    it('done tells QA before the Project has a repository', async () => {
      const story = setup({ role: 'member' });
      story.context.anchorProjectId.mockResolvedValue(null);
      await story.update({ progress: 'done', expectedRowVersion: 3 });
      expect(story.runs.requestRetest).not.toHaveBeenCalled();
      expect(story.notifications.record).toHaveBeenCalledTimes(1);
      expect(story.notifications.record).toHaveBeenCalledWith(
        expect.objectContaining({ projectId: null, workspaceId: 'group-1' }),
      );
    });
  });

  describe('column and assignee', () => {
    it('a move to In QA sets the progress and tells QA', async () => {
      const story = setup({ role: 'member' });
      const result = await story.update({ columnId: 'c-qa' });
      expect(story.requirements.updateStory.mock.calls[0]?.[2]).toBe(3);
      expect(story.written()).toMatchObject({
        progress: 'done',
        card: { columnId: 'c-qa' },
      });
      expect(result.readyForQaNotified).toBe(true);
    });

    it('leaves the progress alone between two columns of one stage', async () => {
      const story = setup({
        role: 'member',
        item: itemRow({ progress: 'in_progress' }),
        card: { column_id: 'c-build' },
      });
      await story.update({ columnId: 'c-build' });
      expect(story.audit.recordBestEffort).not.toHaveBeenCalled();
      await story.update({ columnId: 'c-review' });
      expect(story.written()?.progress).toBeNull();
      expect(story.audit.recordBestEffort).toHaveBeenCalledTimes(1);
      expect(story.audit.recordBestEffort).toHaveBeenCalledWith(
        expect.objectContaining({
          eventCode: 'project.story.moved',
          metadata: expect.objectContaining({
            deliveryProjectId: DP,
            itemId: 'item-1',
            featureName: 'Checkout',
            fromColumn: 'Building',
            toColumn: 'Review',
          }) as unknown,
        }),
      );
    });

    it('stores no column id while the default columns are in use', async () => {
      const story = setup({ role: 'member', columns: [] });
      await story.update({ columnId: 'in_progress' });
      expect(story.written()?.card).toEqual({ columnId: null });
    });

    it('assigns a teammate and tells them', async () => {
      const story = setup({ role: 'member' });
      await story.update({ assigneeId: 'qa-1' });
      expect(story.written()).toMatchObject({
        progress: null,
        card: { assignee: PEOPLE[1] },
      });
      expect(story.notifications.record).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'qa-1',
          projectId: 'p-web',
          eventCode: 'project.story.assigned',
          title: 'Story for you in Shop',
          body: 'Pay by card, from @dev.',
        }),
      );
    });

    it('does not tell someone who takes a story, and records nothing when it stays theirs', async () => {
      const taken = setup({ role: 'member' });
      await taken.update({ assigneeId: 'dev-1' });
      expect(taken.notifications.record).not.toHaveBeenCalled();
      expect(taken.audit.recordBestEffort).toHaveBeenCalledTimes(1);

      const kept = setup({
        role: 'member',
        card: { assignee_id: 'dev-1', assignee_login: 'dev' },
      });
      await kept.update({ assigneeId: 'dev-1' });
      expect(kept.audit.recordBestEffort).not.toHaveBeenCalled();
      await kept.update({ assigneeId: null });
      expect(kept.audit.recordBestEffort).toHaveBeenCalledWith(
        expect.objectContaining({
          eventCode: 'project.story.assigned',
          metadata: expect.objectContaining({
            fromAssignee: 'dev',
            toAssignee: null,
          }) as unknown,
        }),
      );
    });
  });
});
