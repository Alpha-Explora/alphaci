import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
} from '@nestjs/common';

import { ProjectsRepository } from '../../infrastructure/projects.repository';
import { forbidden } from '#kernel/http/coded-errors';
import {
  PROJECT_REQUIREMENTS_READINESS,
  type ProjectRequirementsReadinessPort,
} from '#kernel/ports/project-requirements-readiness.port';
import {
  WORKSPACES_PORT,
  type WorkspacesPort,
} from '#kernel/ports/workspaces.port';
import { projectRequired } from '#kernel/rules/persona-access.errors';
import { assertProjectHasFeatureForRepositoryCreate } from '#kernel/rules/project-features.gate';
import {
  repositoryCreateRequiresFeature,
  repositoryCreateRequiresProject,
  repositoryImportRequiresProject,
} from '#kernel/rules/persona-access.rules';
import { assertMayAddRepository } from '#kernel/rules/repository-entry.gate';

@Injectable()
export class WorkspaceGateService {
  constructor(
    private readonly projectsRepository: ProjectsRepository,
    @Inject(WORKSPACES_PORT)
    private readonly workspacesService: WorkspacesPort,
    @Inject(PROJECT_REQUIREMENTS_READINESS)
    private readonly requirementsReadiness: ProjectRequirementsReadinessPort,
  ) {}

  async assertCanCreateRepositories(
    userId: string,
    deliveryProjectId?: string | null,
    options: { requireFeatures?: boolean } = {},
  ): Promise<void> {
    const role = await this.projectsRepository.findAppRole(userId);
    assertMayAddRepository(role, 'create');
    if (repositoryCreateRequiresProject(role) && !deliveryProjectId) {
      throw projectRequired();
    }
    if (options.requireFeatures !== false) {
      await this.assertProjectHasFeatures(userId, deliveryProjectId, role);
    }
  }

  async assertProjectHasFeatures(
    userId: string,
    deliveryProjectId?: string | null,
    knownRole?: Awaited<ReturnType<ProjectsRepository['findAppRole']>>,
  ): Promise<void> {
    const role =
      knownRole ?? (await this.projectsRepository.findAppRole(userId));
    if (!repositoryCreateRequiresFeature(role)) {
      return;
    }
    await assertProjectHasFeatureForRepositoryCreate(
      this.requirementsReadiness,
      role,
      deliveryProjectId,
    );
  }

  async resolveImplicitWorkspaceId(userId: string): Promise<string> {
    const items = (await this.workspacesService.getMyWorkspaces(userId)).items;

    if (items.length === 1) {
      const only = items[0];
      if (only) {
        return only.id;
      }
    }
    if (items.length === 0) {
      throw new ForbiddenException(
        'Every project belongs to a team. Ask a team admin to add you to one before creating a project.',
      );
    }
    throw new BadRequestException(
      'Select which team this project belongs to before creating it.',
    );
  }

  private async assertWorkspaceMember(
    userId: string,
    workspaceId?: string | null,
  ): Promise<void> {
    if (
      workspaceId &&
      !(await this.projectsRepository.canCreateInWorkspace(userId, workspaceId))
    ) {
      throw forbidden(
        'WORKSPACE_MEMBERSHIP_REQUIRED',
        'You are not a member of the selected group.',
      );
    }
  }

  async resolveWorkspaceIdForImport(
    userId: string,
    workspaceId?: string | null,
    deliveryProjectId?: string | null,
  ): Promise<string> {
    await this.assertWorkspaceMember(userId, workspaceId);
    const role = await this.projectsRepository.findAppRole(userId);
    assertMayAddRepository(role, 'import');
    if (repositoryImportRequiresProject(role) && !deliveryProjectId) {
      throw projectRequired();
    }
    return workspaceId || this.resolveImplicitWorkspaceId(userId);
  }

  async resolveWorkspaceIdForCreate(
    userId: string,
    workspaceId?: string | null,
    deliveryProjectId?: string | null,
    options: { requireFeatures?: boolean } = {},
  ): Promise<string | null> {
    await this.assertWorkspaceMember(userId, workspaceId);
    await this.assertCanCreateRepositories(userId, deliveryProjectId, options);
    if (!workspaceId) {
      return this.resolveImplicitWorkspaceId(userId);
    }
    return workspaceId;
  }
}
