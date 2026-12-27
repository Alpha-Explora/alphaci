import { CiTokensRepository } from './ci-tokens.repository';
import type { DatabaseService } from '#kernel/db/database.service';

const makeDatabaseService = (query: jest.Mock) =>
  ({
    query,
  }) as unknown as DatabaseService;

describe('CiTokensRepository', () => {
  let databaseService: DatabaseService;
  let query: jest.Mock;
  let repository: CiTokensRepository;
  const findOwnership = jest.fn();
  const findUsers = jest.fn();
  const findLatestSubscription = jest.fn();
  const confirmName = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    query = jest.fn();
    databaseService = makeDatabaseService(query);
    repository = new CiTokensRepository(
      databaseService,
      { findOwnership },
      { findUsers } as never,
      { findLatestSubscription },
      { confirmName },
    );
  });

  it('stores only the token hash for a project token', async () => {
    query.mockResolvedValueOnce({ rows: [] });

    await repository.upsertProjectToken({
      projectId: 'project-1',
      tokenHash: 'sha256-token',
      tokenPrefix: 'aci_123456',
    });

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO ci.project_ci_tokens'),
      ['project-1', 'sha256-token', 'aci_123456'],
    );
  });

  const ownership = (repoFullName: string) => ({
    projectId: 'project-1',
    ownerId: 'user-1',
    workspaceId: null,
    repoFullName,
    status: 'provisioned',
  });

  it('loads an active token with project and subscription context', async () => {
    query.mockResolvedValueOnce({
      rows: [{ project_id: 'project-1', token_status: 'active' }],
    });
    findOwnership.mockResolvedValueOnce(ownership('owner/repo'));
    findUsers.mockResolvedValueOnce([{ id: 'user-1', internal: true }]);
    findLatestSubscription.mockResolvedValueOnce({ status: 'active' });

    const result = await repository.findValidationContext(
      'sha256-token',
      'owner/repo',
    );

    expect(result).toEqual({
      project_id: 'project-1',
      user_id: 'user-1',
      repo_full_name: 'owner/repo',
      project_status: 'provisioned',
      token_status: 'active',
      subscription_status: 'active',
      is_internal: true,
    });
    const [sql, params] = query.mock.calls[0] as [string, unknown[]];
    expect(sql).toContain('FROM ci.project_ci_tokens');
    expect(sql).not.toMatch(/projects\.|identity\.|billing\./);
    expect(params).toEqual(['sha256-token']);
    expect(findOwnership).toHaveBeenCalledWith('project-1');
    expect(findLatestSubscription).toHaveBeenCalledWith('user-1');
  });

  it('rejects a token whose project lives in another repository', async () => {
    query.mockResolvedValueOnce({
      rows: [{ project_id: 'project-1', token_status: 'active' }],
    });
    findOwnership.mockResolvedValueOnce(ownership('owner/other'));
    confirmName.mockResolvedValueOnce(false);

    await expect(
      repository.findValidationContext('sha256-token', 'owner/repo'),
    ).resolves.toBeNull();
    expect(findLatestSubscription).not.toHaveBeenCalled();
  });

  it('accepts the new name of a repository that was renamed on GitHub', async () => {
    query.mockResolvedValueOnce({
      rows: [{ project_id: 'project-1', token_status: 'active' }],
    });
    findOwnership.mockResolvedValueOnce(ownership('owner/old-name'));
    confirmName.mockResolvedValueOnce(true);
    findUsers.mockResolvedValueOnce([]);
    findLatestSubscription.mockResolvedValueOnce(null);

    await expect(
      repository.findValidationContext('sha256-token', 'owner/new-name'),
    ).resolves.toMatchObject({ repo_full_name: 'owner/new-name' });
    expect(confirmName).toHaveBeenCalledWith('project-1', 'owner/new-name');
  });

  it('reports no subscription and no internal flag when the owner has neither', async () => {
    query.mockResolvedValueOnce({
      rows: [{ project_id: 'project-1', token_status: 'revoked' }],
    });
    findOwnership.mockResolvedValueOnce(ownership('owner/repo'));
    findUsers.mockResolvedValueOnce([]);
    findLatestSubscription.mockResolvedValueOnce(null);

    await expect(
      repository.findValidationContext('sha256-token', 'owner/repo'),
    ).resolves.toMatchObject({
      token_status: 'revoked',
      subscription_status: null,
      is_internal: null,
    });
  });

  it('revokes active tokens for a project', async () => {
    query.mockResolvedValueOnce({ rows: [] });

    await repository.revokeProjectTokens('project-1');

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining("status = 'revoked'"),
      ['project-1'],
    );
  });

  it('loads token status metadata for a project overview', async () => {
    const row = {
      status: 'revoked',
      token_prefix: 'aci_123456',
      created_at: '2026-06-12T00:00:00.000Z',
      updated_at: '2026-06-12T01:00:00.000Z',
      revoked_at: '2026-06-12T01:00:00.000Z',
    };
    query.mockResolvedValueOnce({ rows: [row] });

    const result = await repository.findProjectTokenStatus('project-1');

    expect(result).toEqual({
      status: 'revoked',
      tokenPrefix: 'aci_123456',
      createdAt: '2026-06-12T00:00:00.000Z',
      updatedAt: '2026-06-12T01:00:00.000Z',
      revokedAt: '2026-06-12T01:00:00.000Z',
    });
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('FROM ci.project_ci_tokens'),
      ['project-1'],
    );
  });
});
