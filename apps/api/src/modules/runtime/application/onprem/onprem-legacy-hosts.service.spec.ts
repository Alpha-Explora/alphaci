import { ForbiddenException } from '@nestjs/common';
import type { DeploymentProjectReferenceLookup } from '#kernel/ports/deployment-runtime.port';
import type { WorkspaceAccessPort } from '#kernel/ports/workspaces.port';
import type { ReleaseRegistryRepository } from '../../infrastructure/repositories/release-registry.repository';
import { OnpremLegacyHostsService } from './onprem-legacy-hosts.service';

function fixture() {
  const releases = { listActiveLegacyHosts: jest.fn().mockResolvedValue([]) };
  const projects = {
    listWorkspaceProjects: jest.fn().mockResolvedValue([]),
    listProjectEnvironments: jest.fn().mockResolvedValue([]),
  };
  const access = {
    assertWorkspaceRole: jest.fn().mockResolvedValue({ role: 'viewer' }),
  };
  const service = new OnpremLegacyHostsService(
    releases as unknown as ReleaseRegistryRepository,
    projects as unknown as DeploymentProjectReferenceLookup,
    access as unknown as WorkspaceAccessPort,
  );
  return { service, releases, projects, access };
}

describe('OnpremLegacyHostsService', () => {
  it('lists active token-registered hosts with their repository and environment', async () => {
    const { service, releases, projects } = fixture();
    projects.listWorkspaceProjects.mockResolvedValue([
      { projectId: 'project-1', repoFullName: 'acme/api' },
      { projectId: 'project-2', repoFullName: null },
    ]);
    releases.listActiveLegacyHosts.mockResolvedValue([
      {
        id: 'host-1',
        name: 'rack-a',
        tokenPrefix: 'aoh_',
        projectId: 'project-1',
        environmentId: 'env-1',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ]);
    projects.listProjectEnvironments.mockResolvedValue([
      { id: 'env-1', slug: 'uat' },
    ]);

    await expect(service.list('workspace-1', 'user-1')).resolves.toEqual([
      {
        id: 'host-1',
        name: 'rack-a',
        tokenPrefix: 'aoh_',
        projectId: 'project-1',
        repoFullName: 'acme/api',
        environmentId: 'env-1',
        environmentSlug: 'uat',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ]);
    expect(releases.listActiveLegacyHosts).toHaveBeenCalledWith([
      'project-1',
      'project-2',
    ]);
    expect(projects.listProjectEnvironments).toHaveBeenCalledTimes(1);
    expect(projects.listProjectEnvironments).toHaveBeenCalledWith('project-1');
  });

  it('returns nothing without querying hosts when the workspace has no projects', async () => {
    const { service, releases } = fixture();

    await expect(service.list('workspace-1', 'user-1')).resolves.toEqual([]);
    expect(releases.listActiveLegacyHosts).not.toHaveBeenCalled();
  });

  it('refuses people outside the workspace', async () => {
    const { service, access, projects } = fixture();
    access.assertWorkspaceRole.mockRejectedValue(new ForbiddenException());

    await expect(service.list('workspace-1', 'user-1')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(projects.listWorkspaceProjects).not.toHaveBeenCalled();
  });
});
