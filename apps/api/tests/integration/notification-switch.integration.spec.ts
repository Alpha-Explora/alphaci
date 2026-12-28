import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';

import type { DatabaseService } from '../../src/kernel/db/database.service';
import { NotificationSwitchRepository } from '../../src/modules/platform-ops/notifications/infrastructure/notification-switch.repository';
import { NotificationsRepository } from '../../src/modules/platform-ops/notifications/infrastructure/notifications.repository';

const dbUrl = process.env['DATABASE_URL'];
const describeDatabase = dbUrl ? describe : describe.skip;

describeDatabase('notification switch and change marker', () => {
  const pool = new Pool({ connectionString: dbUrl });
  const database = {
    query: (sql: string, params?: unknown[]) => pool.query(sql, params),
  } as unknown as DatabaseService;

  afterAll(async () => {
    await pool.query('DELETE FROM notifications.notification_switch');
    await pool.end();
  });

  it('is on until an admin changes it, and keeps one row', async () => {
    const repository = new NotificationSwitchRepository(database);
    const actor = { id: randomUUID(), login: 'admin' };
    await pool.query('DELETE FROM notifications.notification_switch');

    await expect(repository.read()).resolves.toMatchObject({ enabled: true });
    await repository.save(false, actor);
    await repository.save(true, actor);
    await expect(repository.save(false, actor)).resolves.toMatchObject({
      enabled: false,
      changedBy: 'admin',
    });
    await expect(repository.read()).resolves.toMatchObject({ enabled: false });
    const { rows } = await pool.query(
      'SELECT id FROM notifications.notification_switch',
    );
    expect(rows).toHaveLength(1);
  });

  it('changes the marker for a new and a read notification, and has none after opting out', async () => {
    const repository = new NotificationsRepository(database, {
      findProjectPlacements: () => Promise.resolve(new Map()),
    } as never);
    const userId = (
      await pool.query<{ id: string }>(
        'INSERT INTO identity.app_users (login, github_user_id) VALUES ($1, $1) RETURNING id',
        [`marker-${randomUUID()}`],
      )
    ).rows[0]!.id;

    const empty = await repository.changeMarker(userId);
    const { id } = await repository.createForUser({
      userId,
      eventCode: 'quota_reached',
      title: 'Quota reached',
      body: 'Project quota reached.',
    });
    const unread = await repository.changeMarker(userId);
    await expect(repository.changeMarker(userId)).resolves.toBe(unread);
    await repository.markRead(userId, id);
    const read = await repository.changeMarker(userId);

    expect(new Set([empty, unread, read]).size).toBe(3);
    await repository.updatePreferences(userId, { inAppEnabled: false });
    await expect(repository.changeMarker(userId)).resolves.toBeNull();
  });
});
