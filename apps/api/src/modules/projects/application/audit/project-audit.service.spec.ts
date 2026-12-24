import { NotFoundException } from '@nestjs/common';

import type { ProjectLinkPort } from '#kernel/ports/project-link.port';
import type { AuditStoriesRepository } from '../../infrastructure/audit-stories.repository';
import type { ProjectsRepository } from '../../infrastructure/projects.repository';
import type { ProjectGithubActivityService } from '../github-activity/project-github-activity.service';
import { ProjectAuditService } from './project-audit.service';

const WEB = { id: 'web', repo_full_name: 'acme/shop-web', workspace_id: 'g-1' };
const API = { id: 'api', repo_full_name: 'acme/shop-api' };
const HIDDEN = 'hidden';
const FOLDER = {
  deliveryProjectId: 'dp-1',
  groupId: 'g-1',
  name: 'Shop',
  repositories: [WEB.id, API.id, HIDDEN, null].map((projectId) => ({
    projectId,
    name: 'r',
    repoFullName: null,
  })),
};

function event(overrides: Record<string, unknown> = {}) {
  return {
    id: 'e-1',
    workspaceId: 'g-1',
    projectId: null,
    actorUserId: 'u-1',
    actorLogin: 'octo',
    eventCode: 'qa.requirement.progress_changed',
    message: 'QA requirement "Checkout" progress_changed',
    metadata: { itemId: 'story-1' },
    createdAt: '2026-10-01T10:00:00.000000Z',
    scope: 'project' as const,
    ...overrides,
  };
}

function setup(
  options: {
    folder?: unknown;
    linkError?: Error;
    events?: unknown[];
    sync?: Record<string, unknown>;
  } = {},
) {
  const getProjectFolder = jest.fn(() =>
    options.linkError
      ? Promise.reject(options.linkError)
      : Promise.resolve(options.folder === undefined ? FOLDER : options.folder),
  );
  const listVisibleSummariesByIds = jest.fn((ids: string[]) =>
    Promise.resolve([API].filter(({ id }) => ids.includes(id))),
  );
  const auditQuery = {
    listProjectEvents: jest.fn().mockResolvedValue({
      enabled: true,
      items: options.events ?? [event()],
      next: 'cursor',
    }),
    listProjectActors: jest
      .fn()
      .mockResolvedValue([{ id: 'u-1', login: 'octo' }]),
  };
  const syncIfDue = jest.fn(({ id }: { id: string }) =>
    Promise.resolve(options.sync?.[id] ?? null),
  );
  const stories = {
    findTitles: jest
      .fn()
      .mockResolvedValue(new Map([['story-1', 'Pay with a saved card']])),
    findIdsByTitle: jest.fn().mockResolvedValue(['story-1']),
  };
  const service = new ProjectAuditService(
    {
      findByIdAndUser: jest.fn((id: string, userId: string) =>
        Promise.resolve(id === WEB.id && userId === 'dev' ? WEB : null),
      ),
      listVisibleSummariesByIds,
    } as unknown as ProjectsRepository,
    { getProjectFolder } as unknown as ProjectLinkPort,
    auditQuery,
    { syncIfDue } as unknown as ProjectGithubActivityService,
    stories as unknown as AuditStoriesRepository,
  );
  return { service, auditQuery, syncIfDue, stories, getProjectFolder };
}

describe('ProjectAuditService', () => {
  it('covers every repository of the Project the viewer can see', async () => {
    const { service, auditQuery } = setup({
      events: [
        event(),
        event({ id: 'e-2', projectId: API.id, eventCode: 'drift_detected' }),
        event({ id: 'e-3', projectId: WEB.id, eventCode: 'qa.run.signed_off' }),
      ],
    });
    const result = await service.list(WEB.id, 'dev');
    const scope = { projectIds: ['web', 'api'], deliveryProjectId: 'dp-1' };
    expect(auditQuery.listProjectEvents).toHaveBeenCalledWith({
      ...scope,
      before: null,
    });
    expect(auditQuery.listProjectActors).toHaveBeenCalledWith(scope);
    expect(result.repositories).toEqual([
      { id: 'web', name: 'shop-web' },
      { id: 'api', name: 'shop-api' },
    ]);
    expect(result.people).toEqual([{ id: 'u-1', login: 'octo' }]);
    expect(result.items.map(({ repository }) => repository)).toEqual([
      null,
      'shop-api',
      null,
    ]);
  });

  it('names the story of an older event, and trusts a recorded title', async () => {
    const { service, stories } = setup({
      events: [
        event(),
        event({
          id: 'e-2',
          metadata: { itemId: 'gone', itemTitle: 'Refund an order' },
        }),
        event({ id: 'e-3', metadata: { itemId: 'gone' } }),
      ],
    });
    const { items } = await service.list(WEB.id, 'dev');
    expect(stories.findTitles).toHaveBeenCalledWith(['story-1', 'gone']);
    expect(items.map(({ subject }) => subject)).toEqual([
      'Pay with a saved card',
      'Refund an order',
      null,
    ]);
  });

  it('answers 404 and reads nothing for someone who cannot see the repository', async () => {
    const { service, auditQuery, getProjectFolder } = setup();
    await expect(service.list(WEB.id, 'outsider')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(auditQuery.listProjectEvents).not.toHaveBeenCalled();
    expect(getProjectFolder).not.toHaveBeenCalled();
  });

  it('narrows to one visible repository, and refuses a hidden one', async () => {
    const { service, auditQuery } = setup();
    await service.list(WEB.id, 'dev', { repositoryId: API.id });
    expect(auditQuery.listProjectEvents).toHaveBeenCalledWith({
      projectIds: ['api'],
      deliveryProjectId: null,
      before: null,
    });
    await expect(
      service.list(WEB.id, 'dev', { repositoryId: HIDDEN }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('passes the filters on, with the stories a search names', async () => {
    const { service, auditQuery, stories } = setup();
    await service.list(WEB.id, 'dev', {
      limit: 20,
      category: 'qa',
      actorId: 'u-1',
      since: '2026-10-01T00:00:00Z',
      search: 'saved',
    });
    expect(stories.findIdsByTitle).toHaveBeenCalledWith('dp-1', 'saved');
    expect(auditQuery.listProjectEvents).toHaveBeenCalledWith(
      expect.objectContaining({
        limit: 20,
        category: 'qa',
        actorId: 'u-1',
        since: '2026-10-01T00:00:00Z',
        search: 'saved',
        itemIds: ['story-1'],
      }),
    );
  });

  it.each([
    ['is not filed under a Project', { folder: null }],
    ['cannot be looked up', { linkError: new Error('hierarchy down') }],
  ])('shows the repository alone when it %s', async (_label, options) => {
    const { service, auditQuery, stories } = setup(options);
    await service.list(WEB.id, 'dev', { search: 'x' });
    expect(auditQuery.listProjectEvents).toHaveBeenCalledWith({
      projectIds: ['web'],
      deliveryProjectId: null,
      search: 'x',
      itemIds: [],
      before: null,
    });
    expect(stories.findIdsByTitle).not.toHaveBeenCalled();
  });

  it('reads GitHub for each repository on the first page and reports the worst', async () => {
    const { service, syncIfDue } = setup({
      sync: {
        web: { status: 'ok', syncedAt: '2026-10-01T10:00:00Z', ingested: 1 },
        api: { status: 'failed', syncedAt: '2026-10-01T08:00:00Z' },
      },
    });
    const result = await service.list(WEB.id, 'dev', {}, 'token');
    expect(syncIfDue).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'api',
        repo_full_name: 'acme/shop-api',
        workspace_id: 'g-1',
      }),
      'dev',
      'token',
    );
    expect(result.githubSync).toEqual({
      status: 'failed',
      syncedAt: '2026-10-01T08:00:00Z',
    });
  });

  it('leaves GitHub, people and repositories out of an older page', async () => {
    const { service, syncIfDue, auditQuery } = setup();
    const result = await service.list(WEB.id, 'dev', { before: 'cursor' });
    expect(syncIfDue).not.toHaveBeenCalled();
    expect(auditQuery.listProjectActors).not.toHaveBeenCalled();
    expect(Object.keys(result).sort()).toEqual(['enabled', 'items', 'next']);
  });

  it('has no sync line while recording is off', async () => {
    const { service } = setup();
    expect(await service.list(WEB.id, 'dev')).not.toHaveProperty('githubSync');
  });
});
