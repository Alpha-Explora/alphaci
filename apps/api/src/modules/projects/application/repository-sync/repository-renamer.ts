import { Inject, Injectable } from '@nestjs/common';

import { DatabaseService } from '#kernel/db/database.service';
import {
  LINKED_REPOSITORIES,
  type LinkedRepositoriesPort,
} from '#kernel/ports/linked-repositories.port';
import {
  AUDIT_REPOSITORY_NAMES,
  CI_REPOSITORY_NAMES,
  DEPLOYMENT_REPOSITORY_NAMES,
  GITHUB_APP_REPOSITORY_NAMES,
  type RepositoryNameChange,
  type RepositoryNameHolder,
} from '#kernel/ports/repository-name.port';
import { ProjectsRepository } from '../../infrastructure/projects.repository';

@Injectable()
export class RepositoryRenamer {
  private readonly holders: readonly RepositoryNameHolder[];

  constructor(
    private readonly database: DatabaseService,
    projects: ProjectsRepository,
    @Inject(LINKED_REPOSITORIES) linked: LinkedRepositoriesPort,
    @Inject(CI_REPOSITORY_NAMES) ci: RepositoryNameHolder,
    @Inject(GITHUB_APP_REPOSITORY_NAMES) githubApp: RepositoryNameHolder,
    @Inject(AUDIT_REPOSITORY_NAMES) audit: RepositoryNameHolder,
    @Inject(DEPLOYMENT_REPOSITORY_NAMES) deployments: RepositoryNameHolder,
  ) {
    this.holders = [projects, linked, ci, githubApp, audit, deployments];
  }

  async rename(change: RepositoryNameChange): Promise<void> {
    await this.database.withTransaction(async (client) => {
      for (const holder of this.holders) {
        await holder.renameRepository(change, client);
      }
    });
  }
}
