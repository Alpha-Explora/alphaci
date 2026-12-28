import { Injectable } from '@nestjs/common';

import { DatabaseService } from '#kernel/db/database.service';

export interface StoredNotificationSwitch {
  enabled: boolean;
  changedAt: string | null;
  changedBy: string | null;
}

interface NotificationSwitchRow {
  enabled: boolean;
  updated_at: string | Date;
  updated_by_login: string | null;
}

const NEVER_CHANGED: StoredNotificationSwitch = {
  enabled: true,
  changedAt: null,
  changedBy: null,
};

function toSwitch(
  row: NotificationSwitchRow | undefined,
): StoredNotificationSwitch {
  if (!row) return NEVER_CHANGED;
  return {
    enabled: row.enabled,
    changedAt: new Date(row.updated_at).toISOString(),
    changedBy: row.updated_by_login,
  };
}

@Injectable()
export class NotificationSwitchRepository {
  constructor(private readonly database: DatabaseService) {}

  async read(): Promise<StoredNotificationSwitch> {
    const result = await this.database.query<NotificationSwitchRow>(
      `SELECT enabled, updated_at, updated_by_login FROM notifications.notification_switch;`,
    );
    return toSwitch(result.rows[0]);
  }

  async save(
    enabled: boolean,
    actor: { id: string; login: string | null },
  ): Promise<StoredNotificationSwitch> {
    const result = await this.database.query<NotificationSwitchRow>(
      `
        INSERT INTO notifications.notification_switch (
          enabled, updated_by, updated_by_login
        )
        VALUES ($1, $2, $3)
        ON CONFLICT (id) DO UPDATE SET
          enabled = EXCLUDED.enabled,
          updated_by = EXCLUDED.updated_by,
          updated_by_login = EXCLUDED.updated_by_login,
          updated_at = NOW()
        RETURNING enabled, updated_at, updated_by_login;
      `,
      [enabled, actor.id, actor.login],
    );
    return toSwitch(result.rows[0]);
  }
}
