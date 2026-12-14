import { Logger } from '@nestjs/common';

import type {
  AuditEventPublisher,
  NotificationEventPublisher,
} from '#kernel/events/platform-event-publisher.js';
import type {
  GithubProjectPort,
  GithubRepositoryDeletedEvent,
} from '#kernel/ports/github.port';
import type { ProjectsRepository } from '../../infrastructure/projects.repository.js';
import { RepositoryDeletedListener } from './repository-deleted.listener.js';

function setup(deletedRows: Array<{ id: string; user_id: string }>) {
  let deliver: ((event: GithubRepositoryDeletedEvent) => void) | undefined;
  const github = {
    onRepositoryDeleted: jest.fn(
      (listener: (event: GithubRepositoryDeletedEvent) => void) => {
        deliver = listener;
      },
    ),
  };
  const projectsRepository = {
    deleteByRepoFullName: jest.fn().mockResolvedValue(deletedRows),
  };
  const audit = { recordProjectEvent: jest.fn().mockResolvedValue(undefined) };
  const notifications = { record: jest.fn().mockResolvedValue(undefined) };
  const listener = new RepositoryDeletedListener(
    projectsRepository as unknown as ProjectsRepository,
    github as unknown as GithubProjectPort,
    audit as unknown as AuditEventPublisher,
    notifications as unknown as NotificationEventPublisher,
  );
  return { listener, deliver, projectsRepository, audit, notifications };
}

describe('RepositoryDeletedListener', () => {
  it('subscribes to repository.deleted when it is built', () => {
    const { deliver } = setup([]);

    expect(deliver).toEqual(expect.any(Function));
  });

  it('hard-deletes matching projects and records a per-owner event', async () => {
    const { listener, projectsRepository, audit, notifications } = setup([
      { id: 'project-1', user_id: 'user-1' },
      { id: 'project-9', user_id: 'user-2' },
    ]);

    await listener.handle({ repoFullName: 'Alpha-Explora/some-repo' });

    expect(projectsRepository.deleteByRepoFullName).toHaveBeenCalledWith(
      'Alpha-Explora/some-repo',
    );
    for (const [userId, projectId] of [
      ['user-1', 'project-1'],
      ['user-2', 'project-9'],
    ]) {
      expect(audit.recordProjectEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          actorUserId: userId,
          // The row is already gone and audit_events.project_id references
          // it, so a non-null id would fail the insert. The id travels in
          // metadata instead.
          projectId: null,
          eventCode: 'project_deleted_webhook',
          metadata: expect.objectContaining({ deletedProjectId: projectId }),
        }),
      );
    }
    expect(notifications.record).toHaveBeenCalledTimes(2);
    expect(notifications.record).toHaveBeenCalledWith(
      expect.objectContaining({ projectId: null }),
    );
  });

  it('records nothing when no project matches the deleted repository', async () => {
    const { listener, audit, notifications } = setup([]);

    await listener.handle({ repoFullName: 'Alpha-Explora/unknown' });

    expect(audit.recordProjectEvent).not.toHaveBeenCalled();
    expect(notifications.record).not.toHaveBeenCalled();
  });

  it('logs a delivered event that fails instead of throwing it', async () => {
    const { deliver, projectsRepository } = setup([]);
    projectsRepository.deleteByRepoFullName.mockRejectedValue(
      new Error('database down'),
    );
    const warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);

    expect(() =>
      deliver?.({ repoFullName: 'Alpha-Explora/some-repo' }),
    ).not.toThrow();
    await new Promise((resolve) => setImmediate(resolve));

    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('Alpha-Explora/some-repo: Error: database down'),
    );
    warn.mockRestore();
  });
});
