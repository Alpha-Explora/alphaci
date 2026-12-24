import { randomUUID } from 'node:crypto';
import { Client } from 'pg';

import type { DatabaseService } from '../../src/kernel/db/database.service';
import type { AccessDirectoryPort } from '../../src/kernel/ports/access-directory.port';
import {
  AuditEventsRepository,
  type AuditEventListQuery,
} from '../../src/modules/platform-ops/audit/infrastructure/audit-events.repository';
import { AuditStoriesRepository } from '../../src/modules/projects/infrastructure/audit-stories.repository';

const dbUrl = process.env['DATABASE_URL'];
const describeDatabase = dbUrl ? describe : describe.skip;

describeDatabase('Project audit filters (postgres)', () => {
  const client = new Client({ connectionString: dbUrl });
  const database = {
    query: (sql: string, params?: unknown[]) => client.query(sql, params),
  } as unknown as DatabaseService;
  const repository = new AuditEventsRepository(database, {
    findUsers: (ids: readonly string[]) =>
      Promise.resolve(ids.map((id) => ({ id, login: `user-${id}` }))),
  } as unknown as AccessDirectoryPort);
  const stories = new AuditStoriesRepository(database);

  const [web, api, other, project, ana, bo] = Array.from({ length: 6 }, () =>
    randomUUID(),
  ) as [string, string, string, string, string, string];

  beforeAll(async () => {
    await client.connect();
  });
  afterAll(async () => {
    await client.end();
  });
  beforeEach(async () => {
    await client.query('BEGIN');
    await client.query('SET LOCAL session_replication_role = replica');
    const event = (
      projectId: string | null,
      actorUserId: string | null,
      eventCode: string,
      message: string,
      metadata: Record<string, unknown> = {},
    ) =>
      repository.create({
        projectId,
        actorUserId,
        eventCode,
        message,
        metadata,
      });
    await event(web, ana, 'pull_request_merged', 'PR #1 merged');
    await event(api, bo, 'qa.run.signed_off', 'signed off');
    await event(null, ana, 'project.story.moved', 'moved', {
      deliveryProjectId: project,
      itemId: 'story-1',
      itemTitle: 'Pay 100% by card',
    });
    await event(api, null, 'drift_detected', 'Drift detected');
    await event(other, bo, 'pull_request_merged', 'another Project');
    await event(null, bo, 'project.story.moved', 'another Project', {
      deliveryProjectId: randomUUID(),
    });
  });
  afterEach(async () => {
    await client.query('ROLLBACK');
  });

  async function codes(
    filters: Partial<AuditEventListQuery> = {},
  ): Promise<string[]> {
    const rows = await repository.listForProject({
      projectIds: [web, api],
      deliveryProjectId: project,
      limit: 50,
      before: null,
      ...filters,
    });
    return rows.map(({ eventCode }) => eventCode).sort();
  }

  it('reads the Project and its repositories, and nothing else', async () => {
    expect(await codes()).toEqual([
      'drift_detected',
      'project.story.moved',
      'pull_request_merged',
      'qa.run.signed_off',
    ]);
    expect(await codes({ projectIds: [api], deliveryProjectId: null })).toEqual(
      ['drift_detected', 'qa.run.signed_off'],
    );
  });

  it('filters by type, person, time and text', async () => {
    expect(await codes({ category: 'stories' })).toEqual([
      'project.story.moved',
    ]);
    expect(await codes({ category: 'settings' })).toEqual(['drift_detected']);
    expect(await codes({ actorId: bo })).toEqual(['qa.run.signed_off']);
    expect(await codes({ since: '2100-01-01T00:00:00Z' })).toEqual([]);
    expect(await codes({ search: '100% BY' })).toEqual(['project.story.moved']);
    expect(await codes({ search: '100_' })).toEqual([]);
    expect(await codes({ search: 'nothing', itemIds: ['story-1'] })).toEqual([
      'project.story.moved',
    ]);
  });

  it('lists the people who appear in it', async () => {
    const people = await repository.listActors({
      projectIds: [web, api],
      deliveryProjectId: project,
    });
    expect(people.map(({ id }) => id).sort()).toEqual([ana, bo].sort());
  });

  it('looks stories up by id and by title', async () => {
    expect(await stories.findTitles(['not-a-uuid', randomUUID()])).toEqual(
      new Map(),
    );
    expect(await stories.findIdsByTitle(project, 'card')).toEqual([]);
  });
});
