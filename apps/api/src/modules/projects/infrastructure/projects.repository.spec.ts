import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';

import { DatabaseService } from '#kernel/db/database.service.js';
import {
  ACCESS_DIRECTORY,
  type AccessDirectoryPort,
  type AccessScope,
  type DirectoryUser,
} from '#kernel/ports/access-directory.port.js';
import {
  ProjectsRepository,
  type ProvisionedProjectRow,
} from './projects.repository.js';

const fakeRow: ProvisionedProjectRow = {
  id: 'project-1',
  user_id: 'user-1',
  repo_full_name: 'tone/orders-api',
  template_id: 'be-nestjs',
  service_name: 'orders-api',
  workflow_path: '.github/workflows/ci.yml',
  status: 'provisioned',
  github_commit_sha: 'commit-sha',
  github_commit_url: 'https://github.com/tone/orders-api/commit/commit-sha',
  failure_reason: null,
  repo_url: 'https://github.com/tone/orders-api',
  visibility: 'private',
  repo_shape: 'single-app',
  project_type_id: 'nestjs',
  workflow_recipe_id: 'backend-api-ci',
  project_options: { lint: true },
  created_at: '2026-06-05T00:00:00.000Z',
  updated_at: '2026-06-05T00:00:00.000Z',
};

const makeDatabaseService = (rows: ProvisionedProjectRow[] = [fakeRow]) =>
  ({
    query: jest.fn().mockResolvedValue({ rows }),
  }) as unknown as DatabaseService;

const scope: AccessScope = {
  userId: 'user-1',
  platformAdmin: false,
  memberships: [
    { workspaceId: 'workspace-1', role: 'member' },
    { workspaceId: 'workspace-2', role: 'admin' },
    { workspaceId: 'workspace-3', role: 'viewer' },
  ],
  assignedProjectIds: ['project-7'],
};

function directoryUser(overrides: Partial<DirectoryUser>): DirectoryUser {
  return {
    id: 'user-1',
    login: 'tone',
    name: 'Tone',
    appRole: 'member',
    effectiveRole: 'member',
    archived: false,
    internal: false,
    avatarUrl: null,
    ...overrides,
  };
}

describe('ProjectsRepository', () => {
  let repo: ProjectsRepository;
  let db: DatabaseService;
  let directory: jest.Mocked<AccessDirectoryPort>;

  beforeEach(async () => {
    db = makeDatabaseService();
    directory = {
      resolveAccessScope: jest.fn().mockResolvedValue(scope),
      findEffectiveAppRole: jest.fn().mockResolvedValue('lead'),
      findSpecialAccess: jest.fn().mockResolvedValue([]),
      findUsers: jest.fn().mockResolvedValue([]),
      findUserIdsByLogin: jest.fn().mockResolvedValue(new Map()),
      findProjectPlacements: jest.fn().mockResolvedValue(new Map()),
      listActiveWorkspaceMembers: jest.fn().mockResolvedValue([]),
      listAdminGithubLogins: jest.fn().mockResolvedValue(['admin-login']),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProjectsRepository,
        { provide: DatabaseService, useValue: db },
        { provide: ACCESS_DIRECTORY, useValue: directory },
      ],
    }).compile();

    repo = module.get(ProjectsRepository);
  });

  it('creates a provisioned project row', async () => {
    const result = await repo.create({
      userId: 'user-1',
      repoFullName: 'tone/orders-api',
      templateId: 'be-nestjs',
      serviceName: 'orders-api',
      workflowPath: '.github/workflows/ci.yml',
      status: 'provisioned',
      githubCommitSha: 'commit-sha',
      githubCommitUrl: 'https://github.com/tone/orders-api/commit/commit-sha',
      repoUrl: 'https://github.com/tone/orders-api',
      visibility: 'private',
      repoShape: 'single-app',
      projectTypeId: 'nestjs',
      workflowRecipeId: 'backend-api-ci',
      projectOptions: { lint: true },
    });

    expect(db.query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO projects.provisioned_projects'),
      expect.arrayContaining([
        'user-1',
        'tone/orders-api',
        'be-nestjs',
        'orders-api',
        '.github/workflows/ci.yml',
        expect.stringMatching(/^[a-f0-9]{64}$/),
        'commit-sha',
        'provisioned',
        'commit-sha',
        'https://github.com/tone/orders-api/commit/commit-sha',
        null,
        expect.stringContaining(
          '"repoUrl":"https://github.com/tone/orders-api"',
        ),
        expect.any(String),
        null,
        'tone',
        'orders-api',
        'https://github.com/tone/orders-api',
        'private',
        'single-app',
        'nestjs',
        'backend-api-ci',
        'be-nestjs',
        JSON.stringify({ lint: true }),
        null,
      ]),
    );
    const [query, values] = (db.query as jest.Mock).mock.calls[0] as [
      string,
      unknown[],
    ];
    const columnsMatch = query.match(
      /INSERT INTO projects\.provisioned_projects \(([\s\S]*?)\)\s*VALUES/,
    );
    const placeholdersMatch = query.match(/VALUES \(([\s\S]*?)\)\s*RETURNING/);

    if (!columnsMatch?.[1] || !placeholdersMatch?.[1]) {
      throw new Error('Project insert query shape changed unexpectedly');
    }

    const columns =
      columnsMatch[1]
        .split(',')
        .map((column) => column.trim())
        .filter(Boolean) ?? [];
    const placeholders = placeholdersMatch[1].match(/\$\d+/g) ?? [];

    expect(columns).toHaveLength(values.length);
    expect(placeholders).toHaveLength(values.length);
    expect(result).toEqual(fakeRow);
  });

  it('throws when insert returns no row', async () => {
    (db.query as jest.Mock).mockResolvedValueOnce({ rows: [] });

    await expect(
      repo.create({
        userId: 'user-1',
        repoFullName: 'tone/orders-api',
        templateId: 'be-nestjs',
        serviceName: 'orders-api',
        workflowPath: '.github/workflows/ci.yml',
        status: 'provisioned',
      }),
    ).rejects.toThrow('provisioned_projects INSERT returned no row');
  });

  it('lists project rows for a user through the resolved access scope', async () => {
    const result = await repo.listByUser('user-1', 10);

    expect(directory.resolveAccessScope).toHaveBeenCalledWith('user-1');
    expect(db.query).toHaveBeenCalledWith(
      expect.stringContaining('FROM projects.provisioned_projects'),
      [
        'user-1',
        10,
        ...[
          false,
          'user-1',
          ['workspace-1', 'workspace-2', 'workspace-3'],
          ['project-7'],
        ],
      ],
    );
    expect(result).toEqual([fakeRow]);
  });

  it('filters the list to a selected workspace', async () => {
    await repo.listByUser('user-1', 10, 'workspace-1');

    const [query, values] = (db.query as jest.Mock).mock.calls[0] as [
      string,
      unknown[],
    ];
    expect(query).toContain('pp.workspace_id = $7');
    expect(values[6]).toBe('workspace-1');
  });

  it('clamps list limit to 100 and defaults invalid input to 25', async () => {
    await repo.listByUser('user-1', 999);
    await repo.listByUser('user-1', NaN);

    const calls = (db.query as jest.Mock).mock.calls as Array<
      [string, unknown[]]
    >;
    expect(calls[0]?.[1][1]).toBe(100);
    expect(calls[1]?.[1][1]).toBe(25);
  });

  it("computes is_owner against the viewer and reads no other context's tables", async () => {
    await repo.listByUser('user-1', 10);

    const [query] = (db.query as jest.Mock).mock.calls[0] as [string];
    expect(query).toContain('(pp.user_id = $1) AS is_owner');
    expect(query).not.toMatch(/identity\.|orgs\.|hierarchy\./);
  });

  it('shows a project to admins, owners, workspace members and assignees', async () => {
    await repo.listByUser('user-1', 10);

    const [query] = (db.query as jest.Mock).mock.calls[0] as [string];
    expect(query).toContain('$3::boolean');
    expect(query).toContain('pp.user_id = $4');
    expect(query).toContain('pp.workspace_id = ANY($5::uuid[])');
    expect(query).toContain('pp.id = ANY($6::uuid[])');
  });

  it('finds a project by id with the default visibility when allowedRoles is omitted', async () => {
    const result = await repo.findByIdAndUser('project-1', 'user-1');

    expect(db.query).toHaveBeenCalledWith(
      expect.stringContaining('WHERE pp.id = $1'),
      [
        'project-1',
        ...[
          false,
          'user-1',
          ['workspace-1', 'workspace-2', 'workspace-3'],
          ['project-7'],
        ],
      ],
    );
    expect(result).toEqual(fakeRow);
  });

  it('limits findByIdAndUser to the owner and workspaces held in an allowed role', async () => {
    await repo.findByIdAndUser('project-1', 'user-1', [
      'admin',
      'delegated_lead',
    ]);

    expect(db.query).toHaveBeenCalledWith(expect.any(String), [
      'project-1',
      false,
      'user-1',
      ['workspace-2'],
      [],
    ]);
  });

  it('deletes a project row using the default visibility check', async () => {
    (db.query as jest.Mock).mockResolvedValueOnce({ rowCount: 1 });

    const result = await repo.deleteByIdAndUser('project-1', 'user-1');

    expect(result).toBe(true);
    expect(db.query).toHaveBeenCalledWith(
      expect.stringContaining('DELETE FROM projects.provisioned_projects'),
      [
        'project-1',
        ...[
          false,
          'user-1',
          ['workspace-1', 'workspace-2', 'workspace-3'],
          ['project-7'],
        ],
      ],
    );
  });

  it('deletes a project row scoped to a tightened allowedRoles list', async () => {
    (db.query as jest.Mock).mockResolvedValueOnce({ rowCount: 1 });

    await repo.deleteByIdAndUser('project-1', 'user-1', [
      'admin',
      'delegated_lead',
    ]);

    expect(db.query).toHaveBeenCalledWith(expect.any(String), [
      'project-1',
      false,
      'user-1',
      ['workspace-2'],
      [],
    ]);
  });

  it('returns false when deleteByIdAndUser deletes no row', async () => {
    (db.query as jest.Mock).mockResolvedValueOnce({ rowCount: 0 });

    const result = await repo.deleteByIdAndUser('project-1', 'user-1');

    expect(result).toBe(false);
  });

  it('hard-deletes projects by repo_full_name across all owners, case-insensitively', async () => {
    (db.query as jest.Mock).mockResolvedValueOnce({
      rows: [
        { id: 'project-1', user_id: 'user-1' },
        { id: 'project-9', user_id: 'user-2' },
      ],
    });

    const result = await repo.deleteByRepoFullName('Alpha-Explora/Some-Repo');

    expect(db.query).toHaveBeenCalledWith(
      expect.stringContaining('lower(repo_full_name) = lower($1)'),
      ['Alpha-Explora/Some-Repo'],
    );
    const [query] = (db.query as jest.Mock).mock.calls[0] as [string];
    expect(query).toContain('DELETE FROM projects.provisioned_projects');
    expect(query).not.toContain('user_id = $');
    expect(result).toEqual([
      { id: 'project-1', user_id: 'user-1' },
      { id: 'project-9', user_id: 'user-2' },
    ]);
  });

  it('returns an empty array when no project matches the deleted repo', async () => {
    (db.query as jest.Mock).mockResolvedValueOnce({ rows: [] });

    const result = await repo.deleteByRepoFullName('tone/gone-repo');

    expect(result).toEqual([]);
  });

  it('lists every tracked project system-wide, unscoped by user', async () => {
    (db.query as jest.Mock).mockResolvedValueOnce({
      rows: [
        {
          id: 'project-1',
          repo_full_name: 'tone/orders-api',
          user_id: 'user-1',
        },
        {
          id: 'project-2',
          repo_full_name: 'tone/gone-api',
          user_id: 'user-2',
        },
      ],
    });

    const result = await repo.listAllRepoFullNames();

    expect(db.query).toHaveBeenCalledWith(
      expect.stringContaining('FROM projects.provisioned_projects'),
    );
    const [query] = (db.query as jest.Mock).mock.calls[0] as [string];
    expect(query).not.toContain('WHERE');
    expect(result).toEqual([
      { id: 'project-1', repo_full_name: 'tone/orders-api', user_id: 'user-1' },
      { id: 'project-2', repo_full_name: 'tone/gone-api', user_id: 'user-2' },
    ]);
  });

  it('marks every created project as non-example', async () => {
    await repo.create({
      userId: 'user-1',
      repoFullName: 'tone/orders-api',
      templateId: 'be-nestjs',
      serviceName: 'orders-api',
      workflowPath: '.github/workflows/ci.yml',
      status: 'provisioned',
    });

    const [query, values] = (db.query as jest.Mock).mock.calls[0] as [
      string,
      unknown[],
    ];
    expect(query).toContain('is_example');
    expect(values[values.length - 1]).toBe(false);
  });

  it('marks projects orphaned only in workspaces the user manages', async () => {
    (db.query as jest.Mock).mockResolvedValueOnce({ rowCount: 2 });

    await expect(
      repo.markOrphaned(['project-1', 'project-2'], 'user-1'),
    ).resolves.toBe(2);
    expect(db.query).toHaveBeenCalledWith(
      expect.stringContaining("SET status = 'orphaned'"),
      ['user-1', ['workspace-1', 'workspace-2'], ['project-1', 'project-2']],
    );
  });

  describe('canCreateInWorkspace', () => {
    it('allows an active member of the workspace or a platform admin', async () => {
      await expect(
        repo.canCreateInWorkspace('user-1', 'workspace-3'),
      ).resolves.toBe(true);
      await expect(
        repo.canCreateInWorkspace('user-1', 'workspace-9'),
      ).resolves.toBe(false);

      directory.resolveAccessScope.mockResolvedValueOnce({
        ...scope,
        platformAdmin: true,
      });
      await expect(
        repo.canCreateInWorkspace('user-1', 'workspace-9'),
      ).resolves.toBe(true);
    });
  });

  describe('identity lookups', () => {
    it('asks the access directory for the effective app role', async () => {
      await expect(repo.findAppRole('user-1')).resolves.toBe('lead');
      expect(directory.findEffectiveAppRole).toHaveBeenCalledWith('user-1');
      expect(db.query).not.toHaveBeenCalled();
    });

    it('lists workspace leads, and leads and developers, by raw app role', async () => {
      directory.listActiveWorkspaceMembers.mockResolvedValue([
        directoryUser({ id: 'lead-1', appRole: 'lead', effectiveRole: 'lead' }),
        directoryUser({ id: 'dev-1', appRole: 'member' }),
        directoryUser({ id: 'qa-1', appRole: 'qa', effectiveRole: 'qa' }),
      ]);

      await expect(repo.listWorkspaceLeadIds('workspace-1')).resolves.toEqual([
        'lead-1',
      ]);
      await expect(
        repo.listWorkspaceLeadAndDeveloperIds('workspace-1'),
      ).resolves.toEqual(['lead-1', 'dev-1']);
      expect(directory.listActiveWorkspaceMembers).toHaveBeenCalledWith(
        'workspace-1',
      );
    });

    it('lists unarchived workspace members with their effective role', async () => {
      directory.listActiveWorkspaceMembers.mockResolvedValue([
        directoryUser({ id: 'a', login: 'ann', effectiveRole: 'admin' }),
        directoryUser({ id: 'b', login: 'bob', archived: true }),
      ]);

      await expect(repo.listWorkspaceMembers('workspace-1')).resolves.toEqual([
        { id: 'a', login: 'ann', name: 'Tone', role: 'admin' },
      ]);
    });

    it('returns the login, or null for an unknown user', async () => {
      directory.findUsers
        .mockResolvedValueOnce([directoryUser({ login: 'tone' })])
        .mockResolvedValueOnce([]);

      await expect(repo.findUserLogin('user-1')).resolves.toBe('tone');
      await expect(repo.findUserLogin('nobody')).resolves.toBeNull();
    });

    it('lists admin GitHub logins from the directory', async () => {
      await expect(repo.listAdminGithubLogins()).resolves.toEqual([
        'admin-login',
      ]);
    });
  });

  describe('listVisibleReportProjects', () => {
    it('applies the visibility predicate and an optional workspace filter', async () => {
      (db.query as jest.Mock).mockResolvedValueOnce({
        rows: [{ id: 'project-1' }],
      });

      await expect(
        repo.listVisibleReportProjects('user-1', 'w-1'),
      ).resolves.toEqual(['project-1']);

      const [sql, values] = (db.query as jest.Mock).mock.calls[0] as [
        string,
        unknown[],
      ];
      expect(sql).toContain('pp.workspace_id = $1::uuid');
      expect(values).toEqual([
        'w-1',
        null,
        ...[
          false,
          'user-1',
          ['workspace-1', 'workspace-2', 'workspace-3'],
          ['project-7'],
        ],
      ]);
    });

    it('passes a null workspace when unscoped', async () => {
      (db.query as jest.Mock).mockResolvedValueOnce({ rows: [] });
      await repo.listVisibleReportProjects('user-1');
      expect((db.query as jest.Mock).mock.calls[0][1]).toEqual([
        null,
        null,
        ...[
          false,
          'user-1',
          ['workspace-1', 'workspace-2', 'workspace-3'],
          ['project-7'],
        ],
      ]);
    });
  });
});
