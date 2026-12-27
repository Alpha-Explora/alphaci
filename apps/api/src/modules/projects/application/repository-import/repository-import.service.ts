import { Inject, Injectable } from '@nestjs/common';
import type {
  ImportableRepositoriesResponse,
  ImportRepositoriesResponse,
} from '@alphaci/api-contracts';

import { conflict } from '#kernel/http/coded-errors';
import {
  GITHUB_PROJECT_PORT,
  type GithubAccessPort,
  type GithubRepositoriesPort,
  type GitHubInstallationRepository,
} from '#kernel/ports/github.port';
import { repositoryCreateForbidden } from '#kernel/rules/persona-access.errors';
import { canCreateRepository } from '#kernel/rules/persona-access.rules';
import { ProjectsRepository } from '../../infrastructure/projects.repository';
import { ProjectProvisioningApplicationService } from '../lifecycle/project-provisioning-application.service';
import type { ImportRepositoriesDto } from './dto/import-repositories.dto';
import { refusedRepository } from './import-refusals';

const ACCESS_CHECK_CONCURRENCY = 10;

export interface ImportCaller {
  userId: string;
  login: string;
}

interface RepositorySource {
  owner: string | null;
  repositories: GitHubInstallationRepository[];
  truncated: boolean;
}

@Injectable()
export class RepositoryImportService {
  constructor(
    @Inject(GITHUB_PROJECT_PORT)
    private readonly github: GithubRepositoriesPort & GithubAccessPort,
    private readonly projectsRepository: ProjectsRepository,
    private readonly provisioning: ProjectProvisioningApplicationService,
  ) {}

  async listRepositories(
    caller: ImportCaller,
  ): Promise<ImportableRepositoriesResponse> {
    await this.assertCanImport(caller.userId);
    const source = await this.readableRepositories(caller);
    const tracked = await this.projectsRepository.findTrackedRepoFullNames(
      source.repositories.map((repository) => repository.fullName),
    );
    return {
      owner: source.owner,
      truncated: source.truncated,
      items: source.repositories.map((repository) => ({
        repoFullName: repository.fullName,
        name: repository.name,
        private: repository.private,
        language: repository.language,
        pushedAt: repository.pushedAt,
        empty: repository.empty,
        tracked: tracked.has(repository.fullName.toLowerCase()),
      })),
    };
  }

  async importRepositories(
    caller: ImportCaller,
    dto: ImportRepositoriesDto,
  ): Promise<ImportRepositoriesResponse> {
    await this.assertCanImport(caller.userId);
    const wanted = new Set(dto.repoFullNames.map((name) => name.toLowerCase()));
    const { repositories } = await this.readableRepositories(caller, wanted);
    const tracked = await this.projectsRepository.findTrackedRepoFullNames(
      dto.repoFullNames,
    );
    const known = new Map(
      repositories.map((repository) => [
        repository.fullName.toLowerCase(),
        repository,
      ]),
    );

    const refused: ImportRepositoriesResponse['items'] = [];
    const accepted: GitHubInstallationRepository[] = [];
    for (const repoFullName of dto.repoFullNames) {
      const key = repoFullName.toLowerCase();
      const repository = known.get(key);
      if (repository && !tracked.has(key)) accepted.push(repository);
      else {
        refused.push(
          refusedRepository(
            repoFullName,
            repository
              ? 'REPOSITORY_ALREADY_ADDED'
              : 'REPOSITORY_NOT_ACCESSIBLE',
          ),
        );
      }
    }
    if (accepted.length === 0)
      return { deliveryProjectId: null, items: refused };

    const connected = await this.provisioning.connectRepositories(
      caller.userId,
      {
        repositories: accepted,
        workspaceId: dto.workspaceId,
        deliveryProjectId: dto.deliveryProjectId,
        projectName: dto.projectName,
      },
    );
    return {
      deliveryProjectId: connected.deliveryProjectId,
      items: [...connected.items, ...refused],
    };
  }

  private async assertCanImport(userId: string): Promise<void> {
    const role = await this.projectsRepository.findAppRole(userId);
    if (!canCreateRepository(role)) throw repositoryCreateForbidden();
  }

  private async readableRepositories(
    caller: ImportCaller,
    wanted?: ReadonlySet<string>,
  ): Promise<RepositorySource> {
    const { owner, token } = await this.resolveSource(caller.userId);
    const listing = await this.github.listInstallationRepositories(token);
    const candidates = listing.repositories.filter(
      (repository) =>
        !repository.archived &&
        (!wanted || wanted.has(repository.fullName.toLowerCase())),
    );
    return {
      owner,
      truncated: listing.truncated,
      repositories: await this.keepReadable(token, caller.login, candidates),
    };
  }

  private async resolveSource(
    userId: string,
  ): Promise<{ owner: string | null; token: string }> {
    const org = this.github.getEnforcedOrg();
    if (org) {
      const context =
        await this.github.getOrganizationProvisioningContextByLogin(org);
      return { owner: context.ownerLogin, token: context.accessToken };
    }
    const token = await this.github.getInstallationAccessTokenForUser(userId);
    if (!token) {
      throw conflict(
        'GITHUB_ORGANIZATION_REQUIRED',
        'Install the AlphaCI GitHub App on your organization first, then add its repositories.',
      );
    }
    return { owner: null, token };
  }

  private async keepReadable(
    token: string,
    login: string,
    repositories: readonly GitHubInstallationRepository[],
  ): Promise<GitHubInstallationRepository[]> {
    const readable: GitHubInstallationRepository[] = [];
    for (
      let start = 0;
      start < repositories.length;
      start += ACCESS_CHECK_CONCURRENCY
    ) {
      const batch = repositories.slice(start, start + ACCESS_CHECK_CONCURRENCY);
      const allowed = await Promise.all(
        batch.map((repository) =>
          repository.private
            ? this.github.canUserReadRepo(token, repository.fullName, login)
            : Promise.resolve(true),
        ),
      );
      readable.push(...batch.filter((_repository, index) => allowed[index]));
    }
    return readable;
  }
}
