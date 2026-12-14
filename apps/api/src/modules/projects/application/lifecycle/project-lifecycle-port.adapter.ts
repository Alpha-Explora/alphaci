import { Injectable, NotFoundException } from '@nestjs/common';

import type {
  ProjectLifecycleDisconnectOptions,
  ProjectLifecycleDisconnectResult,
  ProjectLifecyclePort,
} from '#kernel/ports/project-lifecycle.port';
import { ProjectsRepository } from '../../infrastructure/projects.repository';
import { ProjectLifecycleService } from './project-lifecycle.service';
import { forbidden } from '#kernel/http/coded-errors';

@Injectable()
export class ProjectLifecyclePortAdapter implements ProjectLifecyclePort {
  constructor(
    private readonly projectLifecycleService: ProjectLifecycleService,
    private readonly projectsRepository: ProjectsRepository,
  ) {}

  async disconnectProject(
    projectId: string,
    userId: string,
    options: ProjectLifecycleDisconnectOptions,
    githubAccessToken?: string | null,
  ): Promise<ProjectLifecycleDisconnectResult> {
    const deleteGithubRepo = options.deleteGithubRepo === true;

    const confirmRepoName = deleteGithubRepo
      ? (await this.projectsRepository.findByIdAndUser(projectId, userId))
          ?.repo_full_name
      : undefined;

    let result: Awaited<
      ReturnType<ProjectLifecycleService['disconnectProject']>
    >;
    try {
      result = await this.projectLifecycleService.disconnectProject(
        projectId,
        userId,
        {
          deleteGithubRepo,
          ...(confirmRepoName !== undefined ? { confirmRepoName } : {}),
          deleteProviderResources: options.deleteProviderResources === true,
          deleteSonarProject: options.deleteSonarProject === true,
        },
        githubAccessToken,
      );
    } catch (error) {
      if (
        error instanceof NotFoundException &&
        (await this.projectsRepository.existsById(projectId))
      ) {
        throw forbidden(
          'PROJECT_DELETE_FORBIDDEN',
          'You do not have access to delete the AlphaCI project behind this repository. Ask a workspace admin or delegated lead.',
        );
      }
      throw error;
    }

    return { githubRepoDeleted: result.githubRepoDeleted };
  }
}
