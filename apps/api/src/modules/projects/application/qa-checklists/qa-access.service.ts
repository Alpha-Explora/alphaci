import { Inject, Injectable } from '@nestjs/common';
import type { TodoPerson } from '@alphaci/api-contracts';
import {
  DELIVERY_PROJECT_OVERVIEW_QUERY,
  type DeliveryProjectOverviewQuery,
} from '#kernel/ports/delivery-project-overview.port';
import {
  PROJECT_LINK_PORT,
  type ProjectLinkPort,
} from '#kernel/ports/project-link.port';

import {
  ProjectsRepository,
  type ProvisionedProjectRow,
} from '../../infrastructure/projects.repository';
import { canManageRequirements } from '#kernel/rules/persona-access.rules';
import type { PlatformAppRole } from '#kernel/ports/platform-admin.port';
import {
  actingQaRole,
  type SpecialAccess,
} from '#kernel/rules/special-access.rules';

@Injectable()
export class QaAccessService {
  constructor(
    private readonly projectsRepository: ProjectsRepository,
    @Inject(DELIVERY_PROJECT_OVERVIEW_QUERY)
    private readonly overview: DeliveryProjectOverviewQuery,
    @Inject(PROJECT_LINK_PORT)
    private readonly projectLink: ProjectLinkPort,
  ) {}

  async canAccessWorkspace(
    userId: string,
    workspaceId: string,
  ): Promise<boolean> {
    return this.projectsRepository.canCreateInWorkspace(userId, workspaceId);
  }

  async canAccessProject(
    userId: string,
    workspaceId: string,
    projectId: string | null,
  ): Promise<boolean> {
    if (!(await this.canAccessWorkspace(userId, workspaceId))) return false;
    if (!projectId || (await this.canManage(userId))) return true;
    return (await this.listMemberProjectIds(userId, [projectId])).has(
      projectId,
    );
  }

  async listMemberProjectIds(
    userId: string,
    projectIds: readonly string[],
  ): Promise<ReadonlySet<string>> {
    if (!projectIds.length) return new Set();
    const facts = await this.overview.getOverviewFacts(projectIds, userId);
    return new Set(projectIds.filter((id) => facts.get(id)?.viewerKind));
  }

  async filterProjectRecipients(
    workspaceId: string,
    projectId: string,
    userIds: readonly (string | null)[],
  ): Promise<string[]> {
    const eligible = await Promise.all(
      userIds.map(async (id) =>
        id && (await this.canAccessProject(id, workspaceId, projectId))
          ? id
          : null,
      ),
    );
    return eligible.filter((id) => id !== null);
  }

  async canManage(userId: string): Promise<boolean> {
    return canManageRequirements(
      await this.projectsRepository.findAppRole(userId),
    );
  }

  async findVisibleProjectWorkspace(
    projectId: string,
    userId: string,
  ): Promise<{ workspaceId: string | null } | null> {
    const project = await this.projectsRepository.findByIdAndUser(
      projectId,
      userId,
    );
    if (!project) {
      return null;
    }
    return { workspaceId: project.workspace_id ?? null };
  }

  async findVisibleProject(
    projectId: string,
    userId: string,
  ): Promise<ProvisionedProjectRow | null> {
    const project = await this.projectsRepository.findByIdAndUser(
      projectId,
      userId,
    );
    if (!project) return null;
    const folder = await this.projectLink.getProjectFolder(projectId);
    if (
      folder &&
      !(await this.canAccessProject(
        userId,
        folder.groupId,
        folder.deliveryProjectId,
      ))
    ) {
      return null;
    }
    return project;
  }

  async findAppRole(userId: string): Promise<PlatformAppRole> {
    return this.projectsRepository.findAppRole(userId);
  }

  async findSpecialAccess(userId: string): Promise<SpecialAccess[]> {
    return this.projectsRepository.findSpecialAccess(userId);
  }

  async findQaRole(userId: string): Promise<PlatformAppRole> {
    const [role, special] = await Promise.all([
      this.projectsRepository.findAppRole(userId),
      this.projectsRepository.findSpecialAccess(userId),
    ]);
    return actingQaRole(role, special);
  }

  async findProjectOwnerId(projectId: string): Promise<string | null> {
    return this.projectsRepository.findOwnerId(projectId);
  }

  async listWorkspaceLeadIds(workspaceId: string): Promise<string[]> {
    return this.projectsRepository.listWorkspaceLeadIds(workspaceId);
  }

  async listWorkspaceLeadAndDeveloperIds(
    workspaceId: string,
    deliveryProjectId: string,
  ): Promise<string[]> {
    const members = await this.listEligibleProjectMembers(
      workspaceId,
      deliveryProjectId,
    );
    return members
      .filter(({ role }) => role === 'lead' || role === 'member')
      .map(({ id }) => id);
  }

  async listWorkspaceQaIds(
    workspaceId: string,
    deliveryProjectId: string,
  ): Promise<string[]> {
    const members = await this.listEligibleProjectMembers(
      workspaceId,
      deliveryProjectId,
    );
    return members.filter(({ role }) => role === 'qa').map(({ id }) => id);
  }

  async listWorkspaceMembers(
    workspaceId: string,
    deliveryProjectId: string,
  ): Promise<TodoPerson[]> {
    const members = await this.listEligibleProjectMembers(
      workspaceId,
      deliveryProjectId,
    );
    return members.map(({ id, login, name }) => ({ id, login, name }));
  }

  findPeople(userIds: readonly string[]): Promise<TodoPerson[]> {
    return this.projectsRepository.findPeople(userIds);
  }

  private async listEligibleProjectMembers(
    workspaceId: string,
    deliveryProjectId: string,
  ) {
    const [members, projectMemberIds] = await Promise.all([
      this.projectsRepository.listWorkspaceMembers(workspaceId),
      this.overview.listActiveMemberIds(deliveryProjectId),
    ]);
    const projectMembers = new Set(projectMemberIds);
    return members.filter(
      ({ id, role }) =>
        role === 'lead' || role === 'admin' || projectMembers.has(id),
    );
  }
}
