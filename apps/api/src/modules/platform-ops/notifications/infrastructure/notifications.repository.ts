import { Inject, Injectable, NotFoundException } from '@nestjs/common';

import { DatabaseService } from '#kernel/db/database.service';
import {
  ACCESS_DIRECTORY,
  type AccessDirectoryPort,
  type ProjectPlacement,
} from '#kernel/ports/access-directory.port';
import { isForeignKeyViolation } from '#kernel/db/postgres-errors';
import type {
  CreateNotificationInput,
  NotificationItem,
  NotificationPreferences,
  NotificationsResponse,
} from '../notifications.types';

interface NotificationRow {
  id: string;
  title: string;
  body: string;
  event_code: string;
  read_at: string | Date | null;
  created_at: string | Date;
  project_id: string | null;
  workspace_id: string | null;
  unread_count?: number | string;
}

interface NotificationPreferencesRow {
  user_id: string;
  in_app_enabled: boolean;
  email_enabled: boolean;
  updated_at: string | Date;
}

@Injectable()
export class NotificationsRepository {
  constructor(
    private readonly databaseService: DatabaseService,
    @Inject(ACCESS_DIRECTORY)
    private readonly accessDirectory: AccessDirectoryPort,
  ) {}

  async isInAppEnabled(userId: string): Promise<boolean> {
    const result = await this.databaseService.query<{ enabled: boolean }>(
      `SELECT COALESCE((SELECT in_app_enabled FROM notifications.notification_preferences WHERE user_id = $1), TRUE) AS enabled`,
      [userId],
    );
    return result.rows[0]?.enabled !== false;
  }

  async changeMarker(userId: string): Promise<string | null> {
    const result = await this.databaseService.query<{ marker: string | null }>(
      `
        SELECT CASE
          WHEN COALESCE((SELECT in_app_enabled FROM notifications.notification_preferences WHERE user_id = $1), TRUE)
          THEN (
            SELECT concat_ws('|', count(*), count(read_at), max(created_at))
            FROM notifications.notifications
            WHERE user_id = $1
          )
        END AS marker;
      `,
      [userId],
    );
    return result.rows[0]?.marker ?? null;
  }

  async listForUser(userId: string): Promise<NotificationsResponse> {
    const result = await this.databaseService.query<NotificationRow>(
      `
        SELECT
          n.id,
          n.title,
          n.body,
          n.event_code,
          n.read_at,
          n.created_at,
          n.project_id,
          n.workspace_id,
          (SELECT count(*)::int FROM notifications.notifications unread
           WHERE unread.user_id = $1 AND unread.read_at IS NULL) AS unread_count
        FROM notifications.notifications n
        WHERE n.user_id = $1
        ORDER BY n.created_at DESC, n.id DESC
        LIMIT 50;
      `,
      [userId],
    );

    const items = await this.toItems(result.rows);
    return {
      enabled: true,
      items,
      unreadCount: Number(result.rows[0]?.unread_count ?? 0),
    };
  }

  async markRead(
    userId: string,
    id: string,
  ): Promise<{ id: string; read: true }> {
    const result = await this.databaseService.query<{ id: string }>(
      `
        UPDATE notifications.notifications
        SET read_at = COALESCE(read_at, NOW())
        WHERE id = $1
          AND user_id = $2
        RETURNING id;
      `,
      [id, userId],
    );

    if (!result.rows[0]) {
      throw new NotFoundException('Notification not found');
    }

    return { id: result.rows[0].id, read: true };
  }

  async createForUser(
    input: CreateNotificationInput,
  ): Promise<NotificationItem> {
    try {
      return await this.insertNotification(input);
    } catch (error) {
      if (
        input.projectId &&
        isForeignKeyViolation(error, 'notifications_project_id_fkey')
      ) {
        return this.insertNotification({ ...input, projectId: null });
      }
      throw error;
    }
  }

  private async insertNotification(
    input: CreateNotificationInput,
  ): Promise<NotificationItem> {
    const result = await this.databaseService.query<NotificationRow>(
      `
        INSERT INTO notifications.notifications (
          user_id,
          project_id,
          event_code,
          title,
          body,
          workspace_id,
          source_event_id
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        ON CONFLICT (user_id, source_event_id)
          WHERE source_event_id IS NOT NULL
        DO UPDATE SET source_event_id = EXCLUDED.source_event_id
        RETURNING id, title, body, event_code, read_at, created_at, project_id, workspace_id;
      `,
      [
        input.userId,
        input.projectId ?? null,
        input.eventCode,
        input.title,
        input.body,
        input.workspaceId ?? null,
        input.sourceEventId ?? null,
      ],
    );

    const row = result.rows[0];
    if (!row) {
      throw new Error('Notification insert did not return a row');
    }
    const [item] = await this.toItems([row]);
    return item as NotificationItem;
  }

  async getPreferences(userId: string): Promise<NotificationPreferences> {
    await this.databaseService.query(
      `
        INSERT INTO notifications.notification_preferences (user_id)
        VALUES ($1)
        ON CONFLICT (user_id) DO NOTHING;
      `,
      [userId],
    );

    const result = await this.databaseService.query<NotificationPreferencesRow>(
      `
        SELECT user_id, in_app_enabled, email_enabled, updated_at
        FROM notifications.notification_preferences
        WHERE user_id = $1;
      `,
      [userId],
    );

    const row = result.rows[0];
    if (!row) {
      throw new Error('Notification preferences query did not return a row');
    }
    return this.toPreferences(row);
  }

  async updatePreferences(
    userId: string,
    input: { inAppEnabled?: boolean; emailEnabled?: boolean },
  ): Promise<NotificationPreferences> {
    const current = await this.getPreferences(userId);
    const result = await this.databaseService.query<NotificationPreferencesRow>(
      `
        INSERT INTO notifications.notification_preferences (
          user_id,
          in_app_enabled,
          email_enabled
        )
        VALUES ($1, $2, $3)
        ON CONFLICT (user_id)
        DO UPDATE SET
          in_app_enabled = EXCLUDED.in_app_enabled,
          email_enabled = EXCLUDED.email_enabled,
          updated_at = NOW()
        RETURNING user_id, in_app_enabled, email_enabled, updated_at;
      `,
      [
        userId,
        input.inAppEnabled ?? current.inAppEnabled,
        input.emailEnabled ?? current.emailEnabled,
      ],
    );

    const row = result.rows[0];
    if (!row) {
      throw new Error('Notification preferences update did not return a row');
    }
    return this.toPreferences(row);
  }

  private async toItems(rows: NotificationRow[]): Promise<NotificationItem[]> {
    const placements = await this.accessDirectory.findProjectPlacements(
      rows
        .map((row) => row.project_id)
        .filter((id): id is string => Boolean(id)),
    );
    return rows.map((row) =>
      this.toItem(
        row,
        row.project_id ? placements.get(row.project_id) : undefined,
      ),
    );
  }

  private toItem(
    row: NotificationRow,
    placement: ProjectPlacement | undefined,
  ): NotificationItem {
    return {
      id: row.id,
      title: row.title,
      body: row.body,
      eventCode: row.event_code,
      readAt: this.toIsoStringOrNull(row.read_at),
      createdAt: this.toIsoString(row.created_at),
      projectId: row.project_id ?? null,
      groupId: row.workspace_id ?? placement?.groupId ?? null,
      deliveryProjectId: placement?.deliveryProjectId ?? null,
    };
  }

  private toIsoString(value: string | Date): string {
    return value instanceof Date ? value.toISOString() : value;
  }

  private toIsoStringOrNull(value: string | Date | null): string | null {
    return value === null ? null : this.toIsoString(value);
  }

  private toPreferences(
    row: NotificationPreferencesRow,
  ): NotificationPreferences {
    return {
      userId: row.user_id,
      inAppEnabled: row.in_app_enabled,
      emailEnabled: row.email_enabled,
      updatedAt: this.toIsoString(row.updated_at),
    };
  }
}
