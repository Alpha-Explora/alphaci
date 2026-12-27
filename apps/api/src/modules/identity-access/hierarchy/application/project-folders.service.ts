import { Inject, Injectable } from '@nestjs/common';
import type {
  TeamProjectFolder,
  TeamProjectFoldersResponse,
} from '@alphaci/api-contracts';

import {
  PROJECT_LOOKUP,
  type ProjectLookupPort,
  type WorkspaceProjectSummary,
} from '#kernel/ports/project-lookup.port';
import {
  PROJECT_REQUIREMENTS_READINESS,
  type ProjectRequirementsReadinessPort,
} from '#kernel/ports/project-requirements-readiness.port';
import {
  REPOSITORY_SYNC,
  type RepositorySyncPort,
} from '#kernel/ports/repository-sync.port';
import {
  canCreateProjectFolder,
  canCreateRepository,
} from '#kernel/rules/persona-access.rules';
import type { AppRole } from '#modules/identity-access/admin/index.js';
import { GROUP_MANAGER_ROLES } from '../domain/hierarchy.types';
import {
  ProjectFoldersRepository,
  type ProjectFolderRow,
} from '../infrastructure/project-folders.repository';
import { HierarchyAccessService } from './hierarchy-access.service';

@Injectable()
export class ProjectFoldersService {
  constructor(
    private readonly projectFoldersRepository: ProjectFoldersRepository,
    private readonly accessService: HierarchyAccessService,
    @Inject(PROJECT_LOOKUP)
    private readonly projectLookup: ProjectLookupPort,
    @Inject(PROJECT_REQUIREMENTS_READINESS)
    private readonly requirementsReadiness: ProjectRequirementsReadinessPort,
    @Inject(REPOSITORY_SYNC)
    private readonly repositorySync: Pick<RepositorySyncPort, 'refreshAll'>,
  ) {}

  async listProjectFolders(
    groupId: string,
    userId: string,
  ): Promise<TeamProjectFoldersResponse> {
    const canManage = await this.resolveCanManage(groupId, userId);
    const role = await this.resolvePersona(userId);
    await this.repositorySync.refreshAll();

    const [rows, archived, linkedProjectIds, projects] = await Promise.all([
      this.projectFoldersRepository.listFolderRows(groupId),
      this.projectFoldersRepository.listArchivedProjects(groupId),
      this.projectFoldersRepository.listLinkedProjectIds(groupId),
      this.projectLookup.listWorkspaceProjects(groupId),
    ]);

    const folders = groupFolders(rows, new Map(projects.map((p) => [p.id, p])));
    const featureCounts = await this.requirementsReadiness.countActiveFeatures(
      folders.map((folder) => folder.deliveryProjectId),
    );
    for (const folder of folders) {
      folder.featureCount = featureCounts.get(folder.deliveryProjectId) ?? 0;
    }

    return {
      groupId,
      canManage,
      canCreateProject: canCreateProjectFolder(role),
      canCreateRepository: canCreateRepository(role),
      folders,
      archivedProjects: archived.map(({ id, name }) => ({
        deliveryProjectId: id,
        name,
      })),
      unfiled: projects
        .filter((project) => !linkedProjectIds.has(project.id))
        .map((project) => ({
          id: project.id,
          name: project.name,
          repoFullName: project.repoFullName,
          role: project.role,
          status: project.status,
          repoShape: project.repoShape,
        })),
    };
  }

  private async resolvePersona(userId: string): Promise<AppRole> {
    if (await this.accessService.isPlatformAdmin(userId)) return 'admin';
    return this.accessService.getAppRole(userId);
  }

  private async resolveCanManage(
    groupId: string,
    userId: string,
  ): Promise<boolean> {
    if (await this.accessService.isPlatformAdmin(userId)) {
      return true;
    }
    const membership = await this.accessService.assertGroupMembership(
      groupId,
      userId,
    );
    return GROUP_MANAGER_ROLES.includes(membership.role);
  }
}

export function groupFolders(
  rows: ProjectFolderRow[],
  projectsById: Map<string, WorkspaceProjectSummary>,
): TeamProjectFolder[] {
  const folders = new Map<string, TeamProjectFolder>();
  for (const row of rows) {
    let folder = folders.get(row.delivery_project_id);
    if (!folder) {
      folder = {
        deliveryProjectId: row.delivery_project_id,
        systemId: row.system_id,
        name: row.name,
        createdAt: row.created_at,
        featureCount: 0,
        repositories: [],
        archivedRepositories: [],
      };
      folders.set(row.delivery_project_id, folder);
    }
    if (!row.repository_id || !row.repository_status) continue;

    const project = row.provisioned_project_id
      ? projectsById.get(row.provisioned_project_id)
      : undefined;
    const list =
      row.repository_status === 'archived'
        ? folder.archivedRepositories
        : folder.repositories;
    list.push({
      repositoryId: row.repository_id,
      name: row.repository_name ?? row.repo_full_name ?? row.repository_id,
      repoFullName: row.repo_full_name,
      status: row.repository_status,
      project: project
        ? {
            id: project.id,
            role: project.role,
            status: project.status,
            repoShape: project.repoShape,
          }
        : null,
    });
  }
  return [...folders.values()];
}
