import { Inject, Injectable, Logger } from '@nestjs/common';
import type {
  ProjectAuditEvent,
  ProjectAuditRepository,
} from '@alphaci/api-contracts';

import { notFound } from '#kernel/http/coded-errors';
import {
  AUDIT_QUERY_PORT,
  type AuditQueryPort,
  type ProjectAuditEventItem,
} from '#kernel/ports/audit.port';
import {
  PROJECT_LINK_PORT,
  type ProjectFolderLink,
  type ProjectLinkPort,
} from '#kernel/ports/project-link.port';
import { AuditStoriesRepository } from '../../infrastructure/audit-stories.repository';
import {
  ProjectsRepository,
  type ProvisionedProjectRow,
} from '../../infrastructure/projects.repository';
import {
  ProjectGithubActivityService,
  type GithubActivityRepository,
} from '../github-activity/project-github-activity.service';
import type {
  ProjectAuditEventsOptions,
  ProjectAuditEventsResponse,
  ProjectGithubSyncStatus,
} from '../lifecycle/projects.service.types';
import {
  combineSyncStatus,
  itemIdOf,
  repositoryLabel,
  repositoryOf,
  subjectOf,
} from './project-audit.rules';

type AuditRepository = ProjectAuditRepository & GithubActivityRepository;

@Injectable()
export class ProjectAuditService {
  private readonly logger = new Logger(ProjectAuditService.name);

  constructor(
    private readonly projectsRepository: ProjectsRepository,
    @Inject(PROJECT_LINK_PORT)
    private readonly projectLinks: ProjectLinkPort,
    @Inject(AUDIT_QUERY_PORT)
    private readonly auditQuery: AuditQueryPort,
    private readonly githubActivity: ProjectGithubActivityService,
    private readonly stories: AuditStoriesRepository,
  ) {}

  async list(
    projectId: string,
    userId: string,
    options: ProjectAuditEventsOptions = {},
    oauthToken: string | null = null,
  ): Promise<ProjectAuditEventsResponse> {
    const project = await this.projectsRepository.findByIdAndUser(
      projectId,
      userId,
    );
    if (!project) {
      throw notFound('PROJECT_NOT_FOUND', 'Project not found');
    }
    const folder = await this.findFolder(projectId);
    const repositories = await this.visibleRepositories(
      project,
      folder,
      userId,
    );
    const { limit, before, repositoryId, search, ...filters } = options;
    if (repositoryId && !repositories.some(({ id }) => id === repositoryId)) {
      throw notFound('REPOSITORY_NOT_FOUND', 'Repository not found');
    }

    const deliveryProjectId = folder?.deliveryProjectId ?? null;
    const scope = {
      projectIds: repositories.map(({ id }) => id),
      deliveryProjectId,
    };
    const firstPage = before === undefined;
    const githubSync = firstPage
      ? await this.syncGithub(repositories, userId, oauthToken)
      : null;
    const [page, people] = await Promise.all([
      this.auditQuery.listProjectEvents({
        ...scope,
        ...(repositoryId
          ? { projectIds: [repositoryId], deliveryProjectId: null }
          : {}),
        ...filters,
        ...(search
          ? {
              search,
              itemIds: deliveryProjectId
                ? await this.stories.findIdsByTitle(deliveryProjectId, search)
                : [],
            }
          : {}),
        ...(limit === undefined ? {} : { limit }),
        before: before ?? null,
      }),
      firstPage ? this.auditQuery.listProjectActors(scope) : null,
    ]);
    return {
      enabled: page.enabled,
      items: await this.describe(page.items, repositories),
      next: page.next,
      ...(people
        ? {
            people,
            repositories: repositories.map(({ id, name }) => ({ id, name })),
          }
        : {}),
      ...(githubSync ? { githubSync } : {}),
    };
  }

  private async findFolder(
    projectId: string,
  ): Promise<ProjectFolderLink | null> {
    try {
      return await this.projectLinks.getProjectFolder(projectId);
    } catch (error) {
      this.logger.warn(
        `Could not resolve the Project for audit of '${projectId}': ${String(error)}`,
      );
      return null;
    }
  }

  private async visibleRepositories(
    project: ProvisionedProjectRow,
    folder: ProjectFolderLink | null,
    userId: string,
  ): Promise<AuditRepository[]> {
    const own = {
      id: project.id,
      name: repositoryLabel(project.repo_full_name),
      repo_full_name: project.repo_full_name,
      workspace_id: project.workspace_id ?? null,
    };
    const siblings = (folder?.repositories ?? []).flatMap(({ projectId }) =>
      projectId && projectId !== project.id ? [projectId] : [],
    );
    if (siblings.length === 0) return [own];
    const rows = await this.projectsRepository.listVisibleSummariesByIds(
      siblings,
      userId,
    );
    return [
      own,
      ...rows.flatMap(({ id, repo_full_name }) =>
        repo_full_name
          ? [
              {
                id,
                name: repositoryLabel(repo_full_name),
                repo_full_name,
                workspace_id: own.workspace_id,
              },
            ]
          : [],
      ),
    ];
  }

  private async syncGithub(
    repositories: readonly AuditRepository[],
    userId: string,
    oauthToken: string | null,
  ): Promise<ProjectGithubSyncStatus | null> {
    const results = await Promise.all(
      repositories.map((repository) =>
        this.githubActivity.syncIfDue(repository, userId, oauthToken),
      ),
    );
    return combineSyncStatus(results.filter((result) => result !== null));
  }

  private async describe(
    events: readonly ProjectAuditEventItem[],
    repositories: readonly AuditRepository[],
  ): Promise<ProjectAuditEvent[]> {
    const names = new Map(repositories.map(({ id, name }) => [id, name]));
    const titles = await this.stories.findTitles(
      events.flatMap((event) => itemIdOf(event) ?? []),
    );
    return events.map((event) => ({
      id: event.id,
      eventCode: event.eventCode,
      message: event.message,
      actorUserId: event.actorUserId,
      actorLogin: event.actorLogin,
      metadata: event.metadata,
      createdAt: event.createdAt,
      scope: event.scope,
      subject: subjectOf(event, titles),
      repository: repositoryOf(event, names),
    }));
  }
}
