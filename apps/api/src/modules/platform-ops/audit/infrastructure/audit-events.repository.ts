import { Inject, Injectable } from '@nestjs/common';
import type { ProjectAuditPerson } from '@alphaci/api-contracts';

import { DatabaseService, type SqlExecutor } from '#kernel/db/database.service';
import type {
  RepositoryNameChange,
  RepositoryNameHolder,
} from '#kernel/ports/repository-name.port';
import {
  ACCESS_DIRECTORY,
  type AccessDirectoryPort,
} from '#kernel/ports/access-directory.port';
import { auditCodeFilter } from '#kernel/rules/audit-category.rules';
import { parseAuditCursor } from '#kernel/rules/audit-cursor.rules';
import { isForeignKeyViolation } from '#kernel/db/postgres-errors';
import type {
  ExternalAuditBatch,
  GithubActivitySyncState,
  ProjectAuditFilters,
  ProjectAuditScope,
  ProjectEventSince,
} from '#kernel/ports/audit.port';
import { JsonObjectSchema, jsonColumn } from '#kernel/text/json';
import { likeContains } from '#kernel/text/like-pattern';

export interface AuditEventRecord {
  id: string;
  workspaceId: string | null;
  projectId: string | null;
  actorUserId: string | null;
  eventCode: string;
  message: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface CreateAuditEventInput {
  workspaceId?: string | null;
  projectId?: string | null;
  actorUserId?: string | null;
  eventCode: string;
  message: string;
  metadata?: Record<string, unknown>;
}

interface AuditEventRow {
  id: string;
  workspace_id: string | null;
  project_id: string | null;
  actor_user_id: string | null;
  event_code: string;
  message: string;
  metadata_json: Record<string, unknown> | string;
  created_at: string;
}

interface AuditEventListRowRaw extends AuditEventRow {
  external_id: string | null;
}

export interface AuditEventListRow extends AuditEventRecord {
  actorLogin: string | null;
  scope: 'repository' | 'project' | 'github';
}

interface GithubSyncRow {
  etag: string | null;
  last_synced_at: string;
}

export interface AuditEventListQuery
  extends ProjectAuditScope, ProjectAuditFilters {
  limit: number;
  before: string | null;
}

const IN_SCOPE = `(
            event.project_id = ANY($1::uuid[])
            OR (
              $2::text IS NOT NULL
              AND event.project_id IS NULL
              AND event.metadata_json ->> 'deliveryProjectId' = $2
            )
          )`;

@Injectable()
export class AuditEventsRepository implements RepositoryNameHolder {
  constructor(
    private readonly databaseService: DatabaseService,
    @Inject(ACCESS_DIRECTORY)
    private readonly accessDirectory: AccessDirectoryPort,
  ) {}

  async create(event: CreateAuditEventInput): Promise<AuditEventRecord> {
    const input = await this.withActorRole(event);
    try {
      return await this.insertEvent(input);
    } catch (error) {
      if (
        input.projectId &&
        isForeignKeyViolation(error, 'audit_events_project_id_fkey')
      ) {
        return this.insertEvent({ ...input, projectId: null });
      }
      throw error;
    }
  }

  private async withActorRole(
    event: CreateAuditEventInput,
  ): Promise<CreateAuditEventInput> {
    if (!event.actorUserId) return event;
    const role = await this.accessDirectory
      .findUsers([event.actorUserId])
      .then(([user]) => user?.effectiveRole)
      .catch(() => undefined);
    return role
      ? { ...event, metadata: { actorRole: role, ...event.metadata } }
      : event;
  }

  private async insertEvent(
    input: CreateAuditEventInput,
  ): Promise<AuditEventRecord> {
    const result = await this.databaseService.query<AuditEventRow>(
      `
        INSERT INTO audit.audit_events (
          workspace_id,
          project_id,
          actor_user_id,
          event_code,
          message,
          metadata_json
        )
        VALUES ($1, $2, $3, $4, $5, $6::jsonb)
        RETURNING *;
      `,
      [
        input.workspaceId ?? null,
        input.projectId ?? null,
        input.actorUserId ?? null,
        input.eventCode,
        input.message,
        JSON.stringify(input.metadata ?? {}),
      ],
    );

    const row = result.rows[0];
    if (!row) {
      throw new Error('Audit event insert did not return a row');
    }

    return this.toRecord(row);
  }

  async listForProject(
    query: AuditEventListQuery,
  ): Promise<AuditEventListRow[]> {
    const cursor = query.before ? parseAuditCursor(query.before) : null;
    const codes = auditCodeFilter(query.category);
    const result = await this.databaseService.query<AuditEventListRowRaw>(
      `
        SELECT
          event.id,
          event.workspace_id,
          event.project_id,
          event.actor_user_id,
          event.external_id,
          event.event_code,
          event.message,
          event.metadata_json,
          to_char(
            event.created_at AT TIME ZONE 'UTC',
            'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'
          ) AS created_at
        FROM audit.audit_events AS event
        WHERE ${IN_SCOPE}
          AND (
            $3::timestamptz IS NULL
            OR event.created_at < $3::timestamptz
            OR (
              $5::uuid IS NOT NULL
              AND event.created_at = $3::timestamptz
              AND event.id < $5::uuid
            )
          )
          AND ($6::text[] IS NULL OR event.event_code LIKE ANY($6::text[]))
          AND (
            $7::text[] IS NULL
            OR NOT event.event_code LIKE ANY($7::text[])
          )
          AND ($8::uuid IS NULL OR event.actor_user_id = $8::uuid)
          AND ($9::timestamptz IS NULL OR event.created_at >= $9::timestamptz)
          AND (
            $10::text IS NULL
            OR event.message ILIKE $10
            OR event.metadata_json ->> 'itemTitle' ILIKE $10
            OR event.metadata_json ->> 'title' ILIKE $10
            OR event.metadata_json ->> 'itemId' = ANY($11::text[])
          )
        ORDER BY event.created_at DESC, event.id DESC
        LIMIT $4;
      `,
      [
        query.projectIds,
        query.deliveryProjectId ?? null,
        cursor?.createdAt ?? null,
        query.limit,
        cursor?.eventId ?? null,
        codes.like,
        codes.notLike,
        query.actorId ?? null,
        query.since ?? null,
        query.search ? likeContains(query.search) : null,
        query.itemIds ?? [],
      ],
    );

    const actorIds = result.rows
      .map((row) => row.actor_user_id)
      .filter((id): id is string => id !== null);
    const actors = new Map(
      (await this.accessDirectory.findUsers(actorIds)).map((user) => [
        user.id,
        user.login,
      ]),
    );
    return result.rows.map((row) => ({
      ...this.toRecord(row),
      actorLogin: row.actor_user_id
        ? (actors.get(row.actor_user_id) ?? null)
        : null,
      scope: row.external_id?.startsWith('github:')
        ? 'github'
        : row.project_id === null
          ? 'project'
          : 'repository',
    }));
  }

  async listActors(scope: ProjectAuditScope): Promise<ProjectAuditPerson[]> {
    const result = await this.databaseService.query<{ id: string }>(
      `
        SELECT DISTINCT event.actor_user_id AS id
        FROM audit.audit_events AS event
        WHERE ${IN_SCOPE}
          AND event.actor_user_id IS NOT NULL;
      `,
      [scope.projectIds, scope.deliveryProjectId ?? null],
    );
    const users = await this.accessDirectory.findUsers(
      result.rows.map(({ id }) => id),
    );
    return users
      .flatMap(({ id, login, avatarUrl, effectiveRole }) =>
        login ? [{ id, login, avatarUrl, role: effectiveRole }] : [],
      )
      .sort((left, right) => left.login.localeCompare(right.login));
  }

  async findLatestEventTimes(
    eventCode: string,
    lookups: readonly ProjectEventSince[],
  ): Promise<Map<string, string>> {
    const result = await this.databaseService.query<{
      project_id: string;
      last_at: string;
    }>(
      `
        SELECT
          lookup.project_id,
          to_char(
            MAX(event.created_at) AT TIME ZONE 'UTC',
            'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'
          ) AS last_at
        FROM unnest($2::uuid[], $3::timestamptz[]) AS lookup(project_id, since)
        JOIN audit.audit_events AS event
          ON event.project_id = lookup.project_id
         AND event.event_code = $1
         AND event.created_at >= lookup.since
        GROUP BY lookup.project_id;
      `,
      [
        eventCode,
        lookups.map((lookup) => lookup.projectId),
        lookups.map((lookup) => lookup.since),
      ],
    );
    return new Map(result.rows.map((row) => [row.project_id, row.last_at]));
  }

  async findRecordedExternalIds(externalIds: string[]): Promise<Set<string>> {
    if (externalIds.length === 0) {
      return new Set();
    }
    const result = await this.databaseService.query<{ external_id: string }>(
      `
        SELECT external_id
        FROM audit.audit_events
        WHERE external_id = ANY($1::text[]);
      `,
      [externalIds],
    );
    return new Set(result.rows.map((row) => row.external_id));
  }

  async insertExternalBatch(batch: ExternalAuditBatch): Promise<number> {
    if (batch.events.length === 0) {
      return 0;
    }
    const actorIds = await this.accessDirectory.findUserIdsByLogin(
      batch.events
        .map((event) => event.actorLogin)
        .filter((login): login is string => Boolean(login)),
    );
    const result = await this.databaseService.query<{ id: string }>(
      `
        INSERT INTO audit.audit_events (
          workspace_id,
          project_id,
          actor_user_id,
          event_code,
          message,
          metadata_json,
          created_at,
          external_id
        )
        SELECT
          $1::uuid,
          $2::uuid,
          e.actor_user_id,
          e.event_code,
          e.message,
          e.metadata::jsonb,
          e.created_at,
          e.external_id
        FROM unnest(
          $3::text[],
          $4::text[],
          $5::text[],
          $6::uuid[],
          $7::text[],
          $8::timestamptz[]
        ) AS e(
          external_id,
          event_code,
          message,
          actor_user_id,
          metadata,
          created_at
        )
        ON CONFLICT (external_id) DO NOTHING
        RETURNING id;
      `,
      [
        batch.workspaceId,
        batch.projectId,
        batch.events.map((event) => event.externalId),
        batch.events.map((event) => event.eventCode),
        batch.events.map((event) => event.message),
        batch.events.map((event) =>
          event.actorLogin
            ? (actorIds.get(event.actorLogin.toLowerCase()) ?? null)
            : null,
        ),
        batch.events.map((event) => JSON.stringify(event.metadata)),
        batch.events.map((event) => event.occurredAt),
      ],
    );
    return result.rows.length;
  }

  async findGithubSyncState(
    repoFullName: string,
  ): Promise<GithubActivitySyncState | null> {
    const result = await this.databaseService.query<GithubSyncRow>(
      `
        SELECT
          etag,
          to_char(
            last_synced_at AT TIME ZONE 'UTC',
            'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'
          ) AS last_synced_at
        FROM audit.github_event_syncs
        WHERE repo_full_name = lower($1);
      `,
      [repoFullName],
    );
    const row = result.rows[0];
    return row ? { etag: row.etag, syncedAt: row.last_synced_at } : null;
  }

  async renameRepository(
    { from, to }: RepositoryNameChange,
    db: SqlExecutor,
  ): Promise<void> {
    await db.query(
      `DELETE FROM audit.github_event_syncs WHERE lower(repo_full_name) IN (lower($1), lower($2));`,
      [from, to],
    );
  }

  async saveGithubSyncState(
    repoFullName: string,
    state: GithubActivitySyncState,
  ): Promise<void> {
    await this.databaseService.query(
      `
        INSERT INTO audit.github_event_syncs (
          repo_full_name,
          etag,
          last_synced_at
        )
        VALUES (lower($1), $2, $3::timestamptz)
        ON CONFLICT (repo_full_name) DO UPDATE SET
          etag = EXCLUDED.etag,
          last_synced_at = EXCLUDED.last_synced_at;
      `,
      [repoFullName, state.etag, state.syncedAt],
    );
  }

  private toRecord(row: AuditEventRow): AuditEventRecord {
    return {
      id: row.id,
      workspaceId: row.workspace_id,
      projectId: row.project_id,
      actorUserId: row.actor_user_id,
      eventCode: row.event_code,
      message: row.message,
      metadata: jsonColumn(
        JsonObjectSchema,
        row.metadata_json,
        'audit.audit_events.metadata_json',
      ),
      createdAt: row.created_at,
    };
  }
}
