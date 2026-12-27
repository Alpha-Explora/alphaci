import { Inject, Injectable } from '@nestjs/common';

import { conflict } from '#kernel/http/coded-errors';
import {
  REPOSITORY_SYNC,
  type RepositorySyncPort,
} from '#kernel/ports/repository-sync.port';
import {
  RepositoriesRepository,
  type RepositoryRecord,
} from '../infrastructure/repositories.repository';
import { repositoryNotFound } from './hierarchy.errors';
import { HierarchyAccessService } from './hierarchy-access.service';

@Injectable()
export class RepositoryLifecycleService {
  constructor(
    private readonly repositories: RepositoriesRepository,
    private readonly access: HierarchyAccessService,
    @Inject(REPOSITORY_SYNC)
    private readonly sync: Pick<
      RepositorySyncPort,
      'renameRepository' | 'setArchived'
    >,
  ) {}

  async rename(
    repositoryId: string,
    userId: string,
    name: string,
  ): Promise<RepositoryRecord> {
    await this.access.assertRepositoryManagerOrPlatformAdmin(
      repositoryId,
      userId,
    );
    await this.sync.renameRepository(repositoryId, name, userId);
    return this.read(repositoryId);
  }

  async setArchived(
    repositoryId: string,
    userId: string,
    archived: boolean,
  ): Promise<RepositoryRecord> {
    await this.access.assertRepositoryManagerOrPlatformAdmin(
      repositoryId,
      userId,
    );
    await this.sync.setArchived(repositoryId, archived, userId);
    return this.read(repositoryId);
  }

  async archiveAll(deliveryProjectId: string, userId: string): Promise<void> {
    const repositories =
      await this.repositories.listByDeliveryProjectForManager(
        deliveryProjectId,
      );
    const failed: string[] = [];
    for (const { id, name, status, repoFullName } of repositories) {
      if (status === 'archived' || !repoFullName) continue;
      try {
        await this.sync.setArchived(id, true, userId);
      } catch {
        failed.push(name);
      }
    }
    if (failed.length > 0) {
      throw conflict(
        'PROJECT_REPOSITORIES_NOT_ARCHIVED',
        `GitHub did not archive ${failed.join(', ')}, so the Project stays open. Try again.`,
        { repositories: failed },
      );
    }
  }

  private async read(repositoryId: string): Promise<RepositoryRecord> {
    const repository = await this.repositories.findById(repositoryId);
    if (!repository) throw repositoryNotFound();
    return repository;
  }
}
