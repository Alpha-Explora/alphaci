import type { DatabaseService } from '#kernel/db/database.service';
import type { ProjectManageAccess } from '../project-manage-access';
import { EnvVarsRepository } from './env-vars.repository';

const metadataRow = {
  id: 'meta-1',
  project_id: 'project-1',
  deployment_target_id: 'target-1',
  environment: 'test',
  key: 'DATABASE_URL',
  provider: 'render',
  value_stored: false,
  last_provisioned_at: '2026-06-12T00:00:00.000Z',
  last_provisioned_by: 'user-1',
  status: 'provisioned',
  error_summary: null,
  removed_at: '2026-06-12T01:00:00.000Z',
};

function setup(rows: unknown[] = [], allowed = true) {
  const query = jest.fn().mockResolvedValue({ rows });
  const access = {
    canManage: jest.fn().mockResolvedValue(allowed),
    canRead: jest.fn().mockResolvedValue(allowed),
  };
  const repository = new EnvVarsRepository(
    { query } as unknown as DatabaseService,
    access as unknown as ProjectManageAccess,
  );
  return { query, access, repository };
}

function sql(query: jest.Mock, call = 0): string {
  return String(query.mock.calls[call]?.[0] ?? '');
}

describe('EnvVarsRepository', () => {
  it('persists env metadata without env values', async () => {
    const { query, repository } = setup();
    await repository.upsertEnvMetadataBatch({
      projectId: 'project-1',
      deploymentTargetId: 'target-1',
      lane: 'preview',
      gitBranch: 'feat/checkout',
      provider: 'render',
      provisionedBy: 'user-1',
      entries: [
        {
          key: 'DATABASE_URL',
          status: 'provisioned',
          errorSummary: null,
        },
      ],
    });

    const queryValues = (query.mock.calls[0]?.[1] ?? []) as unknown[];
    expect(sql(query)).toContain(
      'INSERT INTO env_provisioning.project_env_var_metadata',
    );
    expect(queryValues).toContain('DATABASE_URL');
    expect(queryValues).not.toContain('postgres://secret');
  });

  it('filters removed metadata from active env metadata lists', async () => {
    const { query, repository } = setup();
    await repository.listEnvMetadata('project-1');

    expect(sql(query)).toContain('removed_at IS NULL');
  });

  it('lists env metadata for a user who may read the project', async () => {
    const { query, access, repository } = setup();
    await repository.listEnvMetadataForUser('project-1', 'user-1');

    expect(access.canRead).toHaveBeenCalledWith('project-1', 'user-1');
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('WHERE project_id = $1'),
      ['project-1'],
    );
    expect(sql(query)).not.toMatch(/projects\.|orgs\./);
  });

  it('lists nothing, without querying, for a user who may not read the project', async () => {
    const { query, repository } = setup([], false);

    await expect(
      repository.listEnvMetadataForUser('project-1', 'user-2'),
    ).resolves.toEqual([]);
    expect(query).not.toHaveBeenCalled();
  });

  it('counts existing active env keys for a target and environment', async () => {
    const { query, repository } = setup([{ existing_count: '2' }]);
    await expect(
      repository.countExistingActiveKeys({
        deploymentTargetId: 'target-1',
        lane: 'preview',
        gitBranch: 'feat/checkout',
        keys: ['API_URL', 'DATABASE_URL', 'NEW_KEY'],
      }),
    ).resolves.toBe(2);

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('key = ANY($4::text[])'),
      [
        'target-1',
        'preview',
        'feat/checkout',
        ['API_URL', 'DATABASE_URL', 'NEW_KEY'],
      ],
    );
  });

  it('finds metadata only for a user who manages its project', async () => {
    const { access, repository } = setup([metadataRow]);
    await expect(
      repository.findEnvMetadataForUser('meta-1', 'user-1'),
    ).resolves.toMatchObject({ id: 'meta-1' });
    expect(access.canManage).toHaveBeenCalledWith('project-1', 'user-1');

    access.canManage.mockResolvedValue(false);
    await expect(
      repository.findEnvMetadataForUser('meta-1', 'user-2'),
    ).resolves.toBeNull();
  });

  it('marks env metadata removed without deleting the row', async () => {
    const { query, access, repository } = setup([metadataRow]);
    await expect(
      repository.markEnvMetadataRemoved('meta-1', 'user-1', null),
    ).resolves.toMatchObject({
      id: 'meta-1',
      key: 'DATABASE_URL',
      removedAt: '2026-06-12T01:00:00.000Z',
    });

    expect(access.canManage).toHaveBeenCalledWith('project-1', 'user-1');
    expect(sql(query, 1)).toContain('SET removed_at = NOW()');
    expect(sql(query, 1)).not.toContain('DELETE FROM');
    expect(query.mock.calls[1]?.[1]).toEqual(['meta-1', null]);
  });

  it('refuses to mark metadata removed for a user who does not manage the project', async () => {
    const { query, repository } = setup([metadataRow], false);

    await expect(
      repository.markEnvMetadataRemoved('meta-1', 'user-2', null),
    ).resolves.toBeNull();
    expect(query).toHaveBeenCalledTimes(1);
  });
});
