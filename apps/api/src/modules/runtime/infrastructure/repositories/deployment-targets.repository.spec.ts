import type { DatabaseService } from '#kernel/db/database.service';
import type { ProjectManageAccess } from '../project-manage-access';
import { DeploymentTargetsRepository } from './deployment-targets.repository';

const makeDatabaseService = (query: jest.Mock) =>
  ({ query }) as unknown as DatabaseService;

const makeRow = (overrides = {}) => ({
  id: 'target-1',
  project_id: 'project-1',
  slot: 'backend',
  ownership_mode: 'byo',
  provider: 'render',
  provider_connection_id: 'connection-1',
  provider_project_id: 'srv-1',
  provider_project_name: 'orders-api-test',
  repo_full_name: 'tone/orders-api',
  branch_name: 'test',
  root_directory: '.',
  build_command: 'npm run build',
  start_command: 'npm run start:prod',
  image_url: null,
  environment_map: { NODE_ENV: 'test' },
  deployment_strategy: 'render_existing_service',
  provider_metadata: { dashboardUrl: 'https://dashboard.render.com' },
  status: 'active',
  ...overrides,
});

describe('DeploymentTargetsRepository', () => {
  let query: jest.Mock;
  let canManage: jest.Mock;
  let repository: DeploymentTargetsRepository;

  beforeEach(() => {
    query = jest.fn();
    canManage = jest.fn().mockResolvedValue(true);
    repository = new DeploymentTargetsRepository(makeDatabaseService(query), {
      canManage,
    } as unknown as ProjectManageAccess);
  });

  it('creates deployment target metadata with JSON defaults', async () => {
    query.mockResolvedValueOnce({ rows: [makeRow()] });

    await expect(
      repository.createDeploymentTarget({
        projectId: 'project-1',
        slot: 'backend',
        ownershipMode: 'byo',
        provider: 'render',
        providerConnectionId: 'connection-1',
        providerProjectId: 'srv-1',
        providerProjectName: 'orders-api-test',
        repoFullName: 'tone/orders-api',
        branchName: 'test',
      }),
    ).resolves.toMatchObject({
      id: 'target-1',
      projectId: 'project-1',
      environmentMap: { NODE_ENV: 'test' },
      deploymentStrategy: 'render_existing_service',
    });
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining(
        'INSERT INTO env_provisioning.project_deployment_targets',
      ),
      expect.arrayContaining(['project-1', 'backend', 'byo', 'render']),
    );
  });

  it('throws when create returns no target row', async () => {
    query.mockResolvedValueOnce({ rows: [] });

    await expect(
      repository.createDeploymentTarget({
        projectId: 'project-1',
        slot: 'backend',
        ownershipMode: 'byo',
        provider: 'render',
        providerProjectId: 'srv-1',
        providerProjectName: 'orders-api-test',
        repoFullName: 'tone/orders-api',
        branchName: 'test',
      }),
    ).rejects.toThrow('INSERT returned no row');
  });

  it('lists deployment targets with safe summary defaults', async () => {
    query.mockResolvedValueOnce({
      rows: [
        makeRow({
          provider_connection_id: null,
          environment_map: null,
          deployment_strategy: null,
          provider_metadata: null,
        }),
      ],
    });

    await expect(
      repository.listDeploymentTargets('project-1'),
    ).resolves.toEqual([
      expect.objectContaining({
        providerConnectionId: null,
        environmentMap: {},
        deploymentStrategy: 'provider_native',
        providerMetadata: {},
      }),
    ]);
  });

  it('updates provider metadata and status', async () => {
    query.mockResolvedValueOnce({
      rows: [makeRow({ provider_metadata: { synced: true } })],
    });

    await expect(
      repository.updateProviderMetadata('target-1', { synced: true }, 'active'),
    ).resolves.toMatchObject({
      providerMetadata: { synced: true },
    });
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('SET provider_metadata = $2'),
      ['target-1', '{"synced":true}', 'active'],
    );
  });

  it('merges provider metadata keys in SQL instead of replacing the object', async () => {
    query.mockResolvedValueOnce({ rows: [] });

    await repository.mergeProviderMetadata('target-1', {
      imageUrl: 'ghcr.io/o/i:t',
    });

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining(
        "COALESCE(provider_metadata, '{}'::jsonb) || $2::jsonb",
      ),
      ['target-1', '{"imageUrl":"ghcr.io/o/i:t"}'],
    );
  });

  it('throws when provider metadata update returns no row', async () => {
    query.mockResolvedValueOnce({ rows: [] });

    await expect(
      repository.updateProviderMetadata('target-1', { synced: true }),
    ).rejects.toThrow('UPDATE returned no row');
  });

  it('updates target metadata for a user who manages the project', async () => {
    query.mockResolvedValueOnce({
      rows: [makeRow({ branch_name: 'uat', root_directory: 'apps/api' })],
    });

    await expect(
      repository.updateDeploymentTargetMetadataForUser(
        'project-1',
        'target-1',
        'user-1',
        { branchName: 'uat', rootDirectory: 'apps/api' },
      ),
    ).resolves.toMatchObject({
      branchName: 'uat',
      rootDirectory: 'apps/api',
    });
    expect(canManage).toHaveBeenCalledWith('project-1', 'user-1');
    const [queryText, params] = query.mock.calls[0] as [string, unknown[]];
    expect(queryText).toContain(
      'UPDATE env_provisioning.project_deployment_targets',
    );
    expect(queryText).not.toMatch(/projects\.|orgs\./);
    expect(params.slice(0, 2)).toEqual(['project-1', 'target-1']);
  });

  it('keeps the Render environment name in provider metadata', async () => {
    query.mockResolvedValueOnce({
      rows: [
        makeRow({
          provider_metadata: { renderEnvironmentName: 'production' },
        }),
      ],
    });

    await expect(
      repository.updateDeploymentTargetMetadataForUser(
        'project-1',
        'target-1',
        'user-1',
        { renderEnvironmentName: 'production' },
      ),
    ).resolves.toMatchObject({
      providerMetadata: { renderEnvironmentName: 'production' },
    });
    const [queryText, params] = query.mock.calls[0] as [string, unknown[]];
    expect(queryText).toContain(
      "jsonb_build_object('renderEnvironmentName', $16::text)",
    );
    expect(queryText).not.toContain('render_environment_name');
    expect(params.slice(14)).toEqual([true, 'production']);
  });

  it('does not update a target for a user who does not manage the project', async () => {
    canManage.mockResolvedValue(false);

    await expect(
      repository.updateDeploymentTargetMetadataForUser(
        'project-1',
        'target-1',
        'user-2',
        {},
      ),
    ).resolves.toBeNull();
    expect(query).not.toHaveBeenCalled();
  });

  it('deletes a target and reports whether a row changed', async () => {
    query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 'target-1' }] });

    await expect(
      repository.deleteDeploymentTargetForUser(
        'project-1',
        'target-1',
        'user-1',
      ),
    ).resolves.toBe(true);
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining(
        'DELETE FROM env_provisioning.project_deployment_targets',
      ),
      ['project-1', 'target-1'],
    );
  });

  it('does not delete a target for a user who does not manage the project', async () => {
    canManage.mockResolvedValue(false);

    await expect(
      repository.deleteDeploymentTargetForUser(
        'project-1',
        'target-1',
        'user-2',
      ),
    ).resolves.toBe(false);
    expect(query).not.toHaveBeenCalled();
  });

  it('finds a deployment target for a user who manages its project', async () => {
    query.mockResolvedValueOnce({ rows: [makeRow()] });

    await expect(
      repository.findDeploymentTargetForUser('target-1', 'user-1'),
    ).resolves.toMatchObject({
      id: 'target-1',
      providerProjectName: 'orders-api-test',
    });
    expect(canManage).toHaveBeenCalledWith('project-1', 'user-1');
  });

  it("returns null when a target is missing or not the user's to manage", async () => {
    query.mockResolvedValueOnce({ rows: [] });
    await expect(
      repository.findDeploymentTargetForUser('target-1', 'user-2'),
    ).resolves.toBeNull();

    query.mockResolvedValueOnce({ rows: [makeRow()] });
    canManage.mockResolvedValue(false);
    await expect(
      repository.findDeploymentTargetForUser('target-1', 'user-2'),
    ).resolves.toBeNull();
  });
});
