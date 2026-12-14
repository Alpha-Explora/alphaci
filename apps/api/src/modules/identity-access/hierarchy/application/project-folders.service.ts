import { Inject, Injectable } from '@nestjs/common';

import {
  PROJECT_LOOKUP,
  type ProjectLookupPort,
  type WorkspaceProjectRole,
  type WorkspaceProjectSummary,
} from '#kernel/ports/project-lookup.port';
import {
  PROJECT_REQUIREMENTS_READINESS,
  type ProjectRequirementsReadinessPort,
} from '#kernel/ports/project-requirements-readiness.port';
import {
  canCreateProjectFolder,
  canCreateRepository,
} from '#kernel/rules/persona-access.rules';
import type { AppRole } from '#modules/identity-access/admin/index.js';
import { GROUP_MANAGER_ROLES } from '../domain/hierarchy.types';
import type { RepositoryStatus } from '../domain/hierarchy.types';
import {
  ProjectFoldersRepository,
  type ProjectFolderRow,
} from '../infrastructure/project-folders.repository';
import { HierarchyAccessService } from './hierarchy-access.service';

export interface ProjectFolderRepository {
  repositoryId: string;
  name: string;
  repoFullName: string | null;
  status: RepositoryStatus;
  project: {
    id: string;
    role: WorkspaceProjectRole;
    status: string;
    repoShape: string | null;
  } | null;
}

export interface ProjectFolder {
  deliveryProjectId: string;
  systemId: string;
  name: string;
  createdAt: string;
  featureCount: number;
  repositories: ProjectFolderRepository[];
}

export interface UnfiledProject {
  id: string;
  name: string;
  repoFullName: string | null;
  role: WorkspaceProjectRole;
  status: string;
  repoShape: string | null;
}

export interface ProjectFoldersResult {
  groupId: string;
  canManage: boolean;
  canCreateProject: boolean;
  canCreateRepository: boolean;
  folders: ProjectFolder[];
  unfiled: UnfiledProject[];
}

@Injectable()
export class ProjectFoldersService {
  constructor(
    private readonly projectFoldersRepository: ProjectFoldersRepository,
    private readonly accessService: HierarchyAccessService,
    @Inject(PROJECT_LOOKUP)
    private readonly projectLookup: ProjectLookupPort,
    @Inject(PROJECT_REQUIREMENTS_READINESS)
    private readonly requirementsReadiness: ProjectRequirementsReadinessPort,
  ) {}

  async listProjectFolders(
    groupId: string,
    userId: string,
  ): Promise<ProjectFoldersResult> {
    const canManage = await this.resolveCanManage(groupId, userId);
    const role = await this.resolvePersona(userId);

    const [rows, linkedProjectIds, projects] = await Promise.all([
      this.projectFoldersRepository.listFolderRows(groupId),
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
): ProjectFolder[] {
  const folders = new Map<string, ProjectFolder>();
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
      };
      folders.set(row.delivery_project_id, folder);
    }
    if (!row.repository_id || !row.repository_status) continue;

    const project = row.provisioned_project_id
      ? projectsById.get(row.provisioned_project_id)
      : undefined;
    folder.repositories.push({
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
