import { BadRequestException, Injectable, Logger } from '@nestjs/common';

import type {
  DeliveryProjectOverviewFacts,
  DeliveryProjectOverviewQuery,
} from '#kernel/ports/delivery-project-overview.port';
import type { RepositoryEntry } from '#kernel/rules/repository-entry.gate';
import type {
  EnsureLinkResult,
  ProjectFolderLink,
  ProjectLinkPort,
} from '#kernel/ports/project-link.port';
import {
  ProjectNameRequiredException,
  ProjectNameTakenException,
} from '../../domain/project-name';
import { DeliveryProjectsRepository } from '../../infrastructure/delivery-projects.repository';
import { DeliveryProjectMembersService } from '../../application/delivery-project-members.service';
import { HierarchyAccessService } from '../../application/hierarchy-access.service';
import { HierarchyProjectLinkRepository } from '../infrastructure/hierarchy-project-link.repository';

export interface EnsureProjectLinkInput {
  projectId: string;
  workspaceId: string | null;
  name: string;
  projectName?: string | undefined;
  repoFullName: string;
  visibility?: string | null;
  createdBy: string;
  projectStatus: string;
  deliveryProjectId?: string;
  accessGrant?: 'new-repository' | 'none';
}

@Injectable()
export class HierarchyProjectLinkService
  implements ProjectLinkPort, DeliveryProjectOverviewQuery
{
  private readonly logger = new Logger(HierarchyProjectLinkService.name);

  constructor(
    private readonly repository: HierarchyProjectLinkRepository,
    private readonly accessService: HierarchyAccessService,
    private readonly deliveryProjectsRepository: DeliveryProjectsRepository,
    private readonly projectMembers: DeliveryProjectMembersService,
  ) {}

  async getLinkedRepositoryId(projectId: string): Promise<string | null> {
    try {
      return await this.repository.findLinkedRepositoryId(projectId);
    } catch (error) {
      this.logger.warn(
        `Could not resolve the hierarchy link for project ${projectId}: ${
          error instanceof Error ? error.message : JSON.stringify(error)
        }`,
      );
      return null;
    }
  }

  getProjectFolder(projectId: string): Promise<ProjectFolderLink | null> {
    return this.repository.findProjectFolder(projectId);
  }

  getDeliveryProject(
    deliveryProjectId: string,
  ): Promise<ProjectFolderLink | null> {
    return this.repository.findDeliveryProject(deliveryProjectId);
  }

  listDeliveryProjectsForGroup(
    groupId: string,
  ): Promise<Array<{ id: string; name: string }>> {
    return this.repository.listActiveDeliveryProjects(groupId);
  }

  listActiveMemberIds(deliveryProjectId: string): Promise<string[]> {
    return this.repository.listActiveMemberIds(deliveryProjectId);
  }

  async getOverviewFacts(
    deliveryProjectIds: readonly string[],
    viewerUserId: string,
  ): Promise<Map<string, DeliveryProjectOverviewFacts>> {
    const facts = new Map<string, DeliveryProjectOverviewFacts>(
      deliveryProjectIds.map((id) => [
        id,
        { developers: 0, qa: 0, viewerKind: null, repositories: [] },
      ]),
    );
    const [memberships, repositories] = await Promise.all([
      this.repository.listMembershipSummaries(deliveryProjectIds, viewerUserId),
      this.repository.listLinkedRepositories(deliveryProjectIds),
    ]);
    for (const row of memberships) {
      const entry = facts.get(row.delivery_project_id);
      if (entry) {
        entry.developers = Number(row.developers);
        entry.qa = Number(row.qa);
        entry.viewerKind = row.viewer_kind;
      }
    }
    for (const row of repositories) {
      facts.get(row.delivery_project_id)?.repositories.push({
        projectId: row.project_id,
        repoFullName: row.repo_full_name,
      });
    }
    return facts;
  }

  async ensureLink(
    input: EnsureProjectLinkInput,
  ): Promise<EnsureLinkResult | null> {
    if (!input.workspaceId) return null;

    try {
      if (!(await this.repository.isTeamWorkspace(input.workspaceId))) {
        return null;
      }

      const existing =
        await this.repository.findLinkedRepositoryAndDeliveryProject(
          input.projectId,
        );
      if (existing) return existing;

      const name = input.name.trim() || input.repoFullName.split('/').at(-1);
      if (!name) return null;

      const linked = await this.repository.link({
        projectId: input.projectId,
        workspaceId: input.workspaceId,
        name,
        ...(input.projectName !== undefined && {
          projectName: input.projectName,
        }),
        repoFullName: input.repoFullName,
        visibility: input.visibility === 'public' ? 'public' : 'private',
        createdBy: input.createdBy,
        projectStatus: input.projectStatus,
        ...(input.deliveryProjectId !== undefined && {
          deliveryProjectId: input.deliveryProjectId,
        }),
        origin: input.accessGrant === 'new-repository' ? 'created' : 'attached',
      });

      if (linked && input.accessGrant === 'new-repository') {
        await this.projectMembers.grantForNewRepositoryBestEffort({
          repositoryId: linked.repositoryId,
          deliveryProjectId: linked.deliveryProjectId,
          creatorUserId: input.createdBy,
          assignedBy: input.createdBy,
        });
      }
      return linked;
    } catch (error) {
      if (
        error instanceof ProjectNameTakenException ||
        error instanceof ProjectNameRequiredException
      ) {
        throw error;
      }
      this.logger.warn(
        `Could not link project ${input.projectId} into the hierarchy: ${
          error instanceof Error ? error.message : JSON.stringify(error)
        }`,
      );
      return null;
    }
  }

  async assertProjectNameAvailableForCreate(input: {
    workspaceId: string;
    name: string | undefined;
  }): Promise<void> {
    if (!(await this.repository.isTeamWorkspace(input.workspaceId))) return;
    const name = input.name?.trim();
    if (!name) throw new ProjectNameRequiredException();
    if (await this.repository.isProjectNameTaken(input.workspaceId, name)) {
      throw new ProjectNameTakenException(name);
    }
  }

  async assertDeliveryProjectAvailableForCreate(input: {
    deliveryProjectId: string;
    workspaceId: string;
    userId: string;
    entry?: RepositoryEntry;
  }): Promise<void> {
    const { groupId } =
      await this.accessService.assertCanCreateUnderDeliveryProject(
        input.deliveryProjectId,
        input.userId,
        input.entry,
      );

    if (groupId !== input.workspaceId) {
      throw new BadRequestException(
        `deliveryProjectId ${input.deliveryProjectId} does not belong to the selected team.`,
      );
    }

    const deliveryProject = await this.deliveryProjectsRepository.findById(
      input.deliveryProjectId,
    );
    if (!deliveryProject || deliveryProject.status !== 'active') {
      throw new BadRequestException(
        `Delivery project ${input.deliveryProjectId} is archived and cannot accept new repositories.`,
      );
    }
  }
}
