import type { DatabaseService } from '#kernel/db/database.service';
import { AccessDirectoryRepository } from './access-directory.repository';

const makeRepository = (query: jest.Mock) =>
  new AccessDirectoryRepository({ query } as unknown as DatabaseService);

const userRow = (overrides: Record<string, unknown> = {}) => ({
  id: 'user-1',
  login: 'tone',
  display_name: 'Tone',
  avatar_url: 'https://example.com/tone.png',
  app_role: 'member',
  platform_admin: false,
  archived: false,
  internal: null,
  ...overrides,
});

describe('AccessDirectoryRepository', () => {
  it('resolves the access scope from identity, orgs and hierarchy tables only', async () => {
    const query = jest.fn((sql: string) => {
      if (sql.includes('platform_admin')) {
        return Promise.resolve({ rows: [{ platform_admin: false }] });
      }
      if (sql.includes('orgs.workspace_members')) {
        return Promise.resolve({
          rows: [{ workspace_id: 'workspace-1', role: 'viewer' }],
        });
      }
      return Promise.resolve({
        rows: [{ provisioned_project_id: 'project-7' }],
      });
    });

    await expect(
      makeRepository(query).resolveAccessScope('user-1'),
    ).resolves.toEqual({
      userId: 'user-1',
      platformAdmin: false,
      memberships: [{ workspaceId: 'workspace-1', role: 'viewer' }],
      assignedProjectIds: ['project-7'],
    });
    const statements = query.mock.calls.map(([sql]) => String(sql));
    expect(statements.join('\n')).not.toMatch(/\bprojects\./);
    expect(
      statements.find((sql) => sql.includes('orgs.workspace_members')),
    ).toContain("m.member_status = 'active'");
  });

  it('reads an admin role or a platform_admins row as the admin effective role', async () => {
    const query = jest.fn().mockResolvedValue({
      rows: [
        userRow({ id: 'user-1', app_role: 'lead', platform_admin: true }),
        userRow({ id: 'user-2', app_role: null, internal: true }),
      ],
    });

    await expect(
      makeRepository(query).findUsers(['user-1', 'user-2', 'user-1']),
    ).resolves.toEqual([
      {
        id: 'user-1',
        login: 'tone',
        name: 'Tone',
        avatarUrl: 'https://example.com/tone.png',
        appRole: 'lead',
        effectiveRole: 'admin',
        archived: false,
        internal: false,
      },
      {
        id: 'user-2',
        login: 'tone',
        name: 'Tone',
        avatarUrl: 'https://example.com/tone.png',
        appRole: 'member',
        effectiveRole: 'member',
        archived: false,
        internal: true,
      },
    ]);
    expect(query.mock.calls[0]?.[1]).toEqual([['user-1', 'user-2']]);
  });

  it('skips the database for empty lookups', async () => {
    const query = jest.fn();
    const repository = makeRepository(query);

    await expect(repository.findUsers([])).resolves.toEqual([]);
    await expect(repository.findUserIdsByLogin([])).resolves.toEqual(new Map());
    await expect(repository.findProjectPlacements([])).resolves.toEqual(
      new Map(),
    );
    expect(query).not.toHaveBeenCalled();
  });

  it('defaults an unknown user to the member role', async () => {
    const query = jest.fn().mockResolvedValue({ rows: [] });

    await expect(
      makeRepository(query).findEffectiveAppRole('missing'),
    ).resolves.toBe('member');
  });

  it('matches GitHub logins case-insensitively, keyed by the lower-case login', async () => {
    const query = jest.fn().mockResolvedValue({
      rows: [{ login: 'dev', id: 'user-dev' }],
    });

    await expect(
      makeRepository(query).findUserIdsByLogin(['Dev', 'DEV']),
    ).resolves.toEqual(new Map([['dev', 'user-dev']]));
    expect(query.mock.calls[0]?.[1]).toEqual([['dev']]);
  });

  it('places projects by their hierarchy repository', async () => {
    const query = jest.fn().mockResolvedValue({
      rows: [
        {
          project_id: 'project-1',
          delivery_project_id: 'delivery-1',
          group_id: 'group-1',
        },
      ],
    });

    await expect(
      makeRepository(query).findProjectPlacements(['project-1', 'project-2']),
    ).resolves.toEqual(
      new Map([
        ['project-1', { deliveryProjectId: 'delivery-1', groupId: 'group-1' }],
      ]),
    );
    expect(String(query.mock.calls[0]?.[0])).toContain(
      'FROM hierarchy.repositories',
    );
  });
});
