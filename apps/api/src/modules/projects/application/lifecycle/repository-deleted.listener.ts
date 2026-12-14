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

/**
 * Deletes the projects of a GitHub repository that was deleted on GitHub.
 *
 * GithubModule cannot import ProjectsModule (that would create a
 * Projects → Github → Projects cycle), so the GitHub port emits a
 * `repository.deleted` event when the webhook arrives and this listener
 * subscribes to it. Fire-and-forget is intentional: the webhook has already
 * been acknowledged to GitHub by the time this runs, so failures are logged,
 * not thrown.
 */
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

  /**
   * Hard-deletes every provisioned project matching the deleted repo —
   * matched by repo_full_name across all owners, since the GitHub webhook
   * carries no user context — and records a per-owner product event for
   * each row touched, so the deletion is still visible in audit/notification
   * history even though the row itself is gone.
   *
   * projectId is deliberately `null` on these events, NOT `row.id`: both
   * audit.audit_events.project_id and notifications.notifications.project_id
   * are `REFERENCES projects.provisioned_projects(id)`, and by the time this
   * runs that row has already been deleted — an INSERT referencing it would
   * fail its FK constraint. The deleted project's id is kept in metadata.
   */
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
