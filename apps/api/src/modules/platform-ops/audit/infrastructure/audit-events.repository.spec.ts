import type { DatabaseService } from '#kernel/db/database.service';
import type { AccessDirectoryPort } from '#kernel/ports/access-directory.port';
import { AuditEventsRepository } from './audit-events.repository';

const makeDatabaseService = (query: jest.Mock) =>
  ({ query }) as unknown as DatabaseService;

const makeDirectory = (users: { id: string; login: string | null }[] = []) =>
  ({
    findUsers: jest.fn().mockResolvedValue(users),
    findUserIdsByLogin: jest.fn().mockResolvedValue(new Map()),
  }) as unknown as AccessDirectoryPort;

describe('AuditEventsRepository', () => {
  let query: jest.Mock;
  let directory: AccessDirectoryPort;
  let repository: AuditEventsRepository;

  beforeEach(() => {
    query = jest.fn();
    directory = makeDirectory([{ id: 'user-9', login: 'dev-nine' }]);
    repository = new AuditEventsRepository(
      makeDatabaseService(query),
      directory,
    );
  });

  it('creates an audit event with nullable ownership fields', async () => {
    query.mockResolvedValueOnce({
      rows: [
        {
          id: 'event-1',
          workspace_id: null,
          project_id: 'project-1',
          actor_user_id: 'user-1',
          event_code: 'workflow_pr_created',
          message: 'Workflow update PR created',
          metadata_json: '{"pullRequestNumber":42}',
          created_at: '2026-06-14T00:00:00.000Z',
        },
      ],
    });

    await expect(
      repository.create({
        projectId: 'project-1',
        actorUserId: 'user-1',
        eventCode: 'workflow_pr_created',
        message: 'Workflow update PR created',
        metadata: { pullRequestNumber: 42 },
      }),
    ).resolves.toEqual({
      id: 'event-1',
      workspaceId: null,
      projectId: 'project-1',
      actorUserId: 'user-1',
      eventCode: 'workflow_pr_created',
      message: 'Workflow update PR created',
      metadata: { pullRequestNumber: 42 },
      createdAt: '2026-06-14T00:00:00.000Z',
    });
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO audit.audit_events'),
      [
        null,
        'project-1',
        'user-1',
        'workflow_pr_created',
        'Workflow update PR created',
        '{"pullRequestNumber":42}',
      ],
    );
  });

  it.each([
    [
      'records the role held at the time',
      Promise.resolve([{ effectiveRole: 'lead' }]),
      '{"actorRole":"lead","a":1}',
    ],
    [
      'still records the event when the role cannot be read',
      Promise.reject(new Error('down')),
      '{"a":1}',
    ],
  ])('%s', async (_label, users, metadata) => {
    (directory.findUsers as jest.Mock).mockReturnValueOnce(users);
    query.mockResolvedValueOnce({
      rows: [{ id: 'event-1', metadata_json: '{}' }],
    });
    await repository.create({
      actorUserId: 'user-9',
      eventCode: 'x',
      message: 'x',
      metadata: { a: 1 },
    });
    const [, params] = query.mock.calls.at(-1) as [string, unknown[]];
    expect(params[5]).toBe(metadata);
  });

  describe('an event that names a Project deleted before delivery', () => {
    const projectDeleted = () =>
      Object.assign(new Error('violates foreign key constraint'), {
        code: '23503',
        constraint: 'audit_events_project_id_fkey',
      });
    const stored = (projectId: string | null) => ({
      rows: [
        {
          id: 'event-1',
          workspace_id: 'workspace-1',
          project_id: projectId,
          actor_user_id: 'user-1',
          event_code: 'project_github_repo_deleted',
          message: 'acme/app was deleted from GitHub.',
          metadata_json: '{}',
          created_at: '2026-11-09T00:00:00.000Z',
        },
      ],
    });
    const event = {
      workspaceId: 'workspace-1',
      projectId: 'project-1',
      actorUserId: 'user-1',
      eventCode: 'project_github_repo_deleted',
      message: 'acme/app was deleted from GitHub.',
    };
    const projectIdOfCall = (call: number) =>
      (query.mock.calls[call] as [string, unknown[]])[1][1];

    it('is stored without the Project link instead of being lost', async () => {
      query
        .mockRejectedValueOnce(projectDeleted())
        .mockResolvedValueOnce(stored(null));

      await expect(repository.create(event)).resolves.toMatchObject({
        id: 'event-1',
        workspaceId: 'workspace-1',
        projectId: null,
      });
      expect(query).toHaveBeenCalledTimes(2);
      expect(projectIdOfCall(0)).toBe('project-1');
      expect(projectIdOfCall(1)).toBeNull();
    });

    it('does not retry a failure on another key', async () => {
      query.mockRejectedValueOnce(
        Object.assign(new Error('violates foreign key constraint'), {
          code: '23503',
          constraint: 'audit_events_workspace_id_fkey',
        }),
      );

      await expect(repository.create(event)).rejects.toThrow(
        'violates foreign key constraint',
      );
      expect(query).toHaveBeenCalledTimes(1);
    });

    it('does not retry an event that named no Project', async () => {
      query.mockRejectedValueOnce(projectDeleted());

      await expect(
        repository.create({ ...event, projectId: null }),
      ).rejects.toThrow();
      expect(query).toHaveBeenCalledTimes(1);
    });
  });

  it('throws when audit event insert does not return a row', async () => {
    query.mockResolvedValueOnce({ rows: [] });

    await expect(
      repository.create({
        eventCode: 'workflow_pr_created',
        message: 'Workflow update PR created',
      }),
    ).rejects.toThrow('Audit event insert did not return a row');
  });

  it('lists a repository and its Project events without reading projects.*', async () => {
    query.mockResolvedValueOnce({
      rows: [
        {
          id: 'event-1',
          workspace_id: 'workspace-1',
          project_id: 'project-1',
          actor_user_id: 'user-9',
          event_code: 'drift_detected',
          message: 'Drift detected',
          metadata_json: { severity: 'warning' },
          created_at: '2026-06-14T00:00:00.123456Z',
        },
        {
          id: 'event-2',
          workspace_id: 'workspace-1',
          project_id: null,
          actor_user_id: null,
          event_code: 'qa.requirement.created',
          message: 'QA requirement "Login" created',
          metadata_json: JSON.stringify({ deliveryProjectId: 'dp-1' }),
          created_at: '2026-06-13T00:00:00.000000Z',
        },
      ],
    });

    await expect(
      repository.listForProject({
        projectIds: ['project-1'],
        deliveryProjectId: 'dp-1',
        limit: 10,
        before: '2026-06-15T00:00:00.000000Z',
      }),
    ).resolves.toEqual([
      {
        id: 'event-1',
        workspaceId: 'workspace-1',
        projectId: 'project-1',
        actorUserId: 'user-9',
        actorLogin: 'dev-nine',
        eventCode: 'drift_detected',
        message: 'Drift detected',
        metadata: { severity: 'warning' },
        createdAt: '2026-06-14T00:00:00.123456Z',
        scope: 'repository',
      },
      {
        id: 'event-2',
        workspaceId: 'workspace-1',
        projectId: null,
        actorUserId: null,
        actorLogin: null,
        eventCode: 'qa.requirement.created',
        message: 'QA requirement "Login" created',
        metadata: { deliveryProjectId: 'dp-1' },
        createdAt: '2026-06-13T00:00:00.000000Z',
        scope: 'project',
      },
    ]);
    const [sql, params] = query.mock.calls.at(-1) as [string, unknown[]];
    expect(sql).not.toContain('projects.provisioned_projects');
    expect(sql).not.toMatch(/(?<!actor_)user_id =/);
    expect(sql).not.toContain('identity.');
    expect(directory.findUsers).toHaveBeenCalledWith(['user-9']);
    expect(sql).toContain("metadata_json ->> 'deliveryProjectId'");
    expect(params).toEqual([
      ['project-1'],
      'dp-1',
      '2026-06-15T00:00:00.000000Z',
      10,
      null,
      null,
      null,
      null,
      null,
      null,
      [],
    ]);
  });

  describe('paging by (createdAt, id)', () => {
    const listWith = async (before: string | null) => {
      const query = jest.fn().mockResolvedValue({ rows: [] });
      await new AuditEventsRepository(
        makeDatabaseService(query),
        makeDirectory(),
      ).listForProject({
        projectIds: ['project-1'],
        deliveryProjectId: null,
        limit: 10,
        before,
      });
      return query.mock.calls.at(-1) as [string, unknown[]];
    };

    it('resumes after the named event, within events that share its timestamp', async () => {
      const [sql, params] = await listWith(
        '2026-06-15T00:00:00.000000Z|0a1b2c3d-0000-4000-8000-000000000002',
      );

      expect(sql).toContain('event.created_at = $3::timestamptz');
      expect(sql).toContain('event.id < $5::uuid');
      expect(sql).toContain('ORDER BY event.created_at DESC, event.id DESC');
      expect(params.slice(2, 5)).toEqual([
        '2026-06-15T00:00:00.000000Z',
        10,
        '0a1b2c3d-0000-4000-8000-000000000002',
      ]);
    });

    it('still takes a bare timestamp, meaning strictly older', async () => {
      const [, params] = await listWith('2026-06-15T00:00:00.000000Z');

      expect(params.slice(2, 5)).toEqual([
        '2026-06-15T00:00:00.000000Z',
        10,
        null,
      ]);
    });

    it('starts at the newest event without a cursor', async () => {
      const [, params] = await listWith(null);

      expect(params.slice(2, 5)).toEqual([null, 10, null]);
    });
  });
});

describe('AuditEventsRepository.findLatestEventTimes', () => {
  it('is one statement pairing each project with its own threshold', async () => {
    const query = jest.fn().mockResolvedValue({
      rows: [
        { project_id: 'p-api', last_at: '2026-10-04T09:30:00.123456Z' },
        { project_id: 'p-web', last_at: '2026-10-05T11:00:00.000000Z' },
      ],
    });
    const repository = new AuditEventsRepository(
      makeDatabaseService(query),
      makeDirectory(),
    );

    const times = await repository.findLatestEventTimes('qa.promotion.merged', [
      { projectId: 'p-api', since: '2026-10-03T08:00:00.000000Z' },
      { projectId: 'p-web', since: '2026-10-03T09:00:00.000000Z' },
      { projectId: 'p-db', since: '2026-10-03T10:00:00.000000Z' },
    ]);

    expect(times).toEqual(
      new Map([
        ['p-api', '2026-10-04T09:30:00.123456Z'],
        ['p-web', '2026-10-05T11:00:00.000000Z'],
      ]),
    );
    expect(query).toHaveBeenCalledTimes(1);
    const [sql, params] = query.mock.calls[0] as [string, unknown[]];
    expect(sql).toContain('unnest($2::uuid[], $3::timestamptz[])');
    expect(sql).toContain('event.created_at >= lookup.since');
    expect(sql).toContain('GROUP BY lookup.project_id');
    expect(params).toEqual([
      'qa.promotion.merged',
      ['p-api', 'p-web', 'p-db'],
      [
        '2026-10-03T08:00:00.000000Z',
        '2026-10-03T09:00:00.000000Z',
        '2026-10-03T10:00:00.000000Z',
      ],
    ]);
  });
});
