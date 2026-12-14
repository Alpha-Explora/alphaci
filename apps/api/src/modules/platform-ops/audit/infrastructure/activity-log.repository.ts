import { Inject, Injectable } from '@nestjs/common';

import { DatabaseService } from '#kernel/db/database.service';
import {
  ACCESS_DIRECTORY,
  type AccessDirectoryPort,
} from '#kernel/ports/access-directory.port';
import type {
  GroupActivityLogPort,
  GroupActivityQuery,
  GroupActivityRow,
  UserActivityLogPort,
  UserActivityRow,
} from '#kernel/ports/audit.port';

type GroupActivityEventRow = Omit<GroupActivityRow, 'actor_login'>;

@Injectable()
export class ActivityLogRepository
  implements GroupActivityLogPort, UserActivityLogPort
{
  constructor(
    private readonly databaseService: DatabaseService,
    @Inject(ACCESS_DIRECTORY)
    private readonly accessDirectory: AccessDirectoryPort,
  ) {}

  async listActorEvents(
    actorUserId: string,
    limit: number,
  ): Promise<UserActivityRow[]> {
    const result = await this.databaseService.query<UserActivityRow>(
      `
        SELECT id, event_code, message, created_at
        FROM audit.audit_events
        WHERE actor_user_id = $1
        ORDER BY created_at DESC
        LIMIT $2;
      `,
      [actorUserId, limit],
    );
    return result.rows;
  }

  async listEventsByCodePrefix(
    prefix: string,
    limit: number,
  ): Promise<UserActivityRow[]> {
    const result = await this.databaseService.query<UserActivityRow>(
      `
        SELECT id, event_code, message, created_at
        FROM audit.audit_events
        WHERE event_code LIKE $1
        ORDER BY created_at DESC
        LIMIT $2;
      `,
      [`${prefix}%`, limit],
    );
    return result.rows;
  }

  async listGroupActivity(
    groupId: string,
    query: GroupActivityQuery,
  ): Promise<{ rows: GroupActivityRow[]; nextCursor: string | null }> {
    const limit = Math.min(Math.max(query.limit ?? 50, 1), 200);
    const conditions: string[] = [
      'event.workspace_id = $1',
      "event.event_code LIKE 'hierarchy.%'",
    ];
    const values: unknown[] = [groupId];

    if (query.memberId) {
      values.push(query.memberId);
      conditions.push(`event.actor_user_id = $${values.length}`);
    }
    if (query.systemId) {
      values.push(query.systemId);
      conditions.push(`event.metadata_json ->> 'systemId' = $${values.length}`);
    }
    if (query.deliveryProjectId) {
      values.push(query.deliveryProjectId);
      conditions.push(
        `event.metadata_json ->> 'deliveryProjectId' = $${values.length}`,
      );
    }
    if (query.repositoryId) {
      values.push(query.repositoryId);
      conditions.push(
        `event.metadata_json ->> 'repositoryId' = $${values.length}`,
      );
    }
    if (query.activityType) {
      const eventCodePrefixes: Record<string, string[]> = {
        assignment: ['hierarchy.assignment.'],
        configuration: ['hierarchy.configuration.'],
        membership: ['hierarchy.group.member_', 'hierarchy.group.invitation_'],
        github: [],
      };
      const prefixes = eventCodePrefixes[query.activityType] ?? [];
      if (prefixes.length === 0) {
        conditions.push('FALSE');
      } else {
        const likeConditions = prefixes.map((prefix) => {
          values.push(`${prefix}%`);
          return `event.event_code LIKE $${values.length}`;
        });
        conditions.push(`(${likeConditions.join(' OR ')})`);
      }
    }
    if (query.dateFrom) {
      values.push(query.dateFrom);
      conditions.push(`event.created_at >= $${values.length}`);
    }
    if (query.dateTo) {
      values.push(query.dateTo);
      conditions.push(`event.created_at <= $${values.length}`);
    }
    if (query.cursor) {
      values.push(query.cursor);
      conditions.push(`event.created_at < $${values.length}`);
    }

    values.push(limit + 1);

    const result = await this.databaseService.query<GroupActivityEventRow>(
      `
        SELECT
          event.id, event.event_code, event.message, event.actor_user_id,
          event.metadata_json, event.created_at
        FROM audit.audit_events AS event
        WHERE ${conditions.join(' AND ')}
        ORDER BY event.created_at DESC
        LIMIT $${values.length};
      `,
      values,
    );

    const hasNextPage = result.rows.length > limit;
    const page = hasNextPage ? result.rows.slice(0, limit) : result.rows;
    const nextCursor = hasNextPage ? (page.at(-1)?.created_at ?? null) : null;
    const logins = new Map(
      (
        await this.accessDirectory.findUsers(
          page
            .map((row) => row.actor_user_id)
            .filter((id): id is string => id !== null),
        )
      ).map((user) => [user.id, user.login]),
    );
    const rows = page.map((row) => ({
      ...row,
      actor_login: row.actor_user_id
        ? (logins.get(row.actor_user_id) ?? null)
        : null,
    }));
    return { rows, nextCursor };
  }
}
