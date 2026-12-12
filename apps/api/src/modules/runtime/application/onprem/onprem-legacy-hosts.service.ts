import { Inject, Injectable } from '@nestjs/common';
import type { LegacyOnpremHost } from '@alphaci/api-contracts';

import {
  DEPLOYMENT_PROJECT_REFERENCE_LOOKUP,
  type DeploymentProjectReferenceLookup,
} from '#kernel/ports/deployment-runtime.port';
import {
  WORKSPACE_ACCESS_PORT,
  type WorkspaceAccessPort,
} from '#kernel/ports/workspaces.port';
import { ReleaseRegistryRepository } from '../../infrastructure/repositories/release-registry.repository';

@Injectable()
export class OnpremLegacyHostsService {
  constructor(
    private readonly releases: ReleaseRegistryRepository,
    @Inject(DEPLOYMENT_PROJECT_REFERENCE_LOOKUP)
    private readonly projects: DeploymentProjectReferenceLookup,
    @Inject(WORKSPACE_ACCESS_PORT) private readonly access: WorkspaceAccessPort,
  ) {}

  async list(workspaceId: string, userId: string): Promise<LegacyOnpremHost[]> {
    await this.access.assertWorkspaceRole(workspaceId, userId, [
      'admin',
      'delegated_lead',
      'member',
      'viewer',
    ]);
    const projects = await this.projects.listWorkspaceProjects(workspaceId);
    if (!projects.length) return [];
    const repoByProject = new Map(
      projects.map((project) => [project.projectId, project.repoFullName]),
    );
    const hosts = await this.releases.listActiveLegacyHosts([
      ...repoByProject.keys(),
    ]);
    const slugs = await this.environmentSlugs(
      new Set(hosts.map((host) => host.projectId)),
    );
    return hosts.map((host) => ({
      id: host.id,
      name: host.name,
      tokenPrefix: host.tokenPrefix,
      projectId: host.projectId,
      repoFullName: repoByProject.get(host.projectId) ?? null,
      environmentId: host.environmentId,
      environmentSlug: slugs.get(host.environmentId) ?? null,
      createdAt: host.createdAt,
    }));
  }

  private async environmentSlugs(
    projectIds: ReadonlySet<string>,
  ): Promise<Map<string, string>> {
    const environments = await Promise.all(
      [...projectIds].map((projectId) =>
        this.projects.listProjectEnvironments(projectId),
      ),
    );
    return new Map(
      environments
        .flat()
        .map((environment) => [environment.id, environment.slug]),
    );
  }
}
