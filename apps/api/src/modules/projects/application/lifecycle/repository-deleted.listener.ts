import { Inject, Injectable, Logger } from '@nestjs/common';

import {
  AuditEventPublisher,
  NotificationEventPublisher,
} from '#kernel/events/platform-event-publisher.js';
import {
  GITHUB_PROJECT_PORT,
  type GithubRepositoriesPort,
  type GithubRepositoryDeletedEvent,
} from '#kernel/ports/github.port';
import { ProjectsRepository } from '../../infrastructure/projects.repository';
import { ProductEventsService } from './product-events.service';

@Injectable()
export class RepositoryDeletedListener {
  private readonly logger = new Logger(RepositoryDeletedListener.name);
  private readonly productEvents: ProductEventsService;

  constructor(
    private readonly projectsRepository: ProjectsRepository,
    @Inject(GITHUB_PROJECT_PORT)
    githubService: GithubRepositoriesPort,
    auditEventPublisher: AuditEventPublisher,
    notificationEventPublisher: NotificationEventPublisher,
  ) {
    this.productEvents = new ProductEventsService(
      auditEventPublisher,
      notificationEventPublisher,
    );
    githubService.onRepositoryDeleted((event) => {
      this.handle(event).catch((error) => {
        this.logger.warn(
          `Failed to process repository.deleted webhook for ${event.repoFullName}: ${String(error)}`,
        );
      });
    });
  }

  async handle(event: GithubRepositoryDeletedEvent): Promise<void> {
    const deletedRows = await this.projectsRepository.deleteByRepoFullName(
      event.repoFullName,
    );
    if (deletedRows.length === 0) {
      return;
    }

    this.logger.log(
      `Deleted ${deletedRows.length} project(s) after GitHub reported ${event.repoFullName} deleted`,
    );

    await Promise.all(
      deletedRows.map((row) =>
        this.productEvents.record({
          userId: row.user_id,
          projectId: null,
          eventCode: 'project_deleted_webhook',
          title: 'Repository deleted on GitHub',
          body: `The GitHub repository ${event.repoFullName} was deleted, so this project has been deleted.`,
          metadata: {
            repoFullName: event.repoFullName,
            source: 'webhook',
            deletedProjectId: row.id,
          },
        }),
      ),
    );
  }
}
