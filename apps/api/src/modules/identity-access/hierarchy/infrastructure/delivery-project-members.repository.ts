import { Injectable } from '@nestjs/common';
import type { DeliveryProjectMember } from '@alphaci/api-contracts';
import type { PoolClient } from 'pg';

import { DatabaseService } from '#kernel/db/database.service';
import type {
  DeliveryProjectMemberKind,
  DeliveryProjectMemberStatus,
} from '../domain/hierarchy.types';

export type DeliveryProjectMemberRecord = DeliveryProjectMember;

interface MemberRow {
  id: string;
  delivery_project_id: string;
  user_id: string;
  member_kind: DeliveryProjectMemberKind;
  status: DeliveryProjectMemberStatus;
  is_dev_lead: boolean;
  added_by: string | null;
  created_at: string;
  updated_at: string;
  login?: string | null;
  display_name?: string | null;
  avatar_url?: string | null;
}

const MEMBER_COLUMNS = `
  m.id, m.delivery_project_id, m.user_id, m.member_kind, m.status,
  m.is_dev_lead, m.added_by, m.created_at, m.updated_at,
  u.login, u.display_name, u.avatar_url`;

@Injectable()
export class DeliveryProjectMembersRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async listActive(
    deliveryProjectId: string,
  ): Promise<DeliveryProjectMemberRecord[]> {
    const result = await this.databaseService.query<MemberRow>(
      `
        SELECT ${MEMBER_COLUMNS}
        FROM hierarchy.delivery_project_members AS m
        LEFT JOIN identity.app_users AS u ON u.id = m.user_id
        WHERE m.delivery_project_id = $1 AND m.status = 'active'
          AND u.archived_at IS NULL
        ORDER BY m.is_dev_lead DESC, CASE m.member_kind WHEN 'developer' THEN 1 ELSE 2 END,
          lower(u.login) ASC;
      `,
      [deliveryProjectId],
    );
    return result.rows.map((row) => this.toRecord(row));
  }

  async listActiveDeveloperUserIdsWithClient(
    client: Pick<PoolClient, 'query'>,
    deliveryProjectId: string,
  ): Promise<string[]> {
    const result = await client.query<{ user_id: string }>(
      `
        SELECT user_id
        FROM hierarchy.delivery_project_members
        WHERE delivery_project_id = $1
          AND member_kind = 'developer'
          AND status = 'active'
        ORDER BY created_at ASC;
      `,
      [deliveryProjectId],
    );
    return result.rows.map((row) => row.user_id);
  }

  async findActive(
    deliveryProjectId: string,
    userId: string,
    client: Pick<DatabaseService, 'query'> = this.databaseService,
  ): Promise<DeliveryProjectMemberRecord | null> {
    const result = await client.query<MemberRow>(
      `
        SELECT ${MEMBER_COLUMNS}
        FROM hierarchy.delivery_project_members AS m
        LEFT JOIN identity.app_users AS u ON u.id = m.user_id
        WHERE m.delivery_project_id = $1 AND m.user_id = $2 AND m.status = 'active';
      `,
      [deliveryProjectId, userId],
    );
    const row = result.rows[0];
    return row ? this.toRecord(row) : null;
  }

  async upsertActiveWithClient(
    client: Pick<PoolClient, 'query'>,
    input: {
      deliveryProjectId: string;
      userId: string;
      memberKind: DeliveryProjectMemberKind;
      addedBy: string;
    },
  ): Promise<{ member: DeliveryProjectMemberRecord; changed: boolean }> {
    const result = await client.query<MemberRow>(
      `
        WITH upserted AS (
          INSERT INTO hierarchy.delivery_project_members AS existing (
            delivery_project_id, user_id, member_kind, status, added_by
          )
          VALUES ($1, $2, $3, 'active', $4)
          ON CONFLICT (delivery_project_id, user_id)
          DO UPDATE SET
            member_kind = EXCLUDED.member_kind,
            is_dev_lead = existing.is_dev_lead
              AND existing.status = 'active'
              AND EXCLUDED.member_kind = 'developer',
            status = 'active',
            added_by = EXCLUDED.added_by,
            updated_at = NOW()
          WHERE existing.status <> 'active' OR existing.member_kind <> EXCLUDED.member_kind
          RETURNING *
        )
        SELECT ${MEMBER_COLUMNS}
        FROM upserted AS m
        LEFT JOIN identity.app_users AS u ON u.id = m.user_id;
      `,
      [input.deliveryProjectId, input.userId, input.memberKind, input.addedBy],
    );
    const row = result.rows[0];
    if (row) return { member: this.toRecord(row), changed: true };
    const member = await this.findActive(
      input.deliveryProjectId,
      input.userId,
      client,
    );
    if (!member) throw new Error('Active Project membership could not be read');
    return { member, changed: false };
  }

  async setDevLeadWithClient(
    client: Pick<PoolClient, 'query'>,
    deliveryProjectId: string,
    userId: string | null,
  ): Promise<{
    previous: string | null;
    current: DeliveryProjectMemberRecord | null;
  }> {
    await client.query(
      'SELECT id FROM hierarchy.delivery_projects WHERE id = $1 FOR UPDATE;',
      [deliveryProjectId],
    );
    const cleared = await client.query<{ user_id: string }>(
      `
        UPDATE hierarchy.delivery_project_members
        SET is_dev_lead = FALSE, updated_at = NOW()
        WHERE delivery_project_id = $1 AND is_dev_lead
        RETURNING user_id;
      `,
      [deliveryProjectId],
    );
    const previous = cleared.rows[0]?.user_id ?? null;
    if (userId === null) return { previous, current: null };
    const named = await client.query<MemberRow>(
      `
        WITH named AS (
          UPDATE hierarchy.delivery_project_members
          SET is_dev_lead = TRUE, updated_at = NOW()
          WHERE delivery_project_id = $1 AND user_id = $2
            AND status = 'active' AND member_kind = 'developer'
          RETURNING *
        )
        SELECT ${MEMBER_COLUMNS}
        FROM named AS m
        JOIN identity.app_users AS u ON u.id = m.user_id
        WHERE u.app_role = 'member' AND u.archived_at IS NULL;
      `,
      [deliveryProjectId, userId],
    );
    const row = named.rows[0];
    return { previous, current: row ? this.toRecord(row) : null };
  }

  async markRemovedWithClient(
    client: Pick<PoolClient, 'query'>,
    deliveryProjectId: string,
    userId: string,
  ): Promise<DeliveryProjectMemberRecord | null> {
    const result = await client.query<MemberRow>(
      `
        WITH removed AS (
          UPDATE hierarchy.delivery_project_members
          SET status = 'removed', is_dev_lead = FALSE, updated_at = NOW()
          WHERE delivery_project_id = $1 AND user_id = $2 AND status = 'active'
          RETURNING *
        )
        SELECT ${MEMBER_COLUMNS}
        FROM removed AS m
        LEFT JOIN identity.app_users AS u ON u.id = m.user_id;
      `,
      [deliveryProjectId, userId],
    );
    const row = result.rows[0];
    return row ? this.toRecord(row) : null;
  }

  async markRemovedForUserInGroupWithClient(
    client: Pick<PoolClient, 'query'>,
    groupId: string,
    userId: string,
  ): Promise<number> {
    const result = await client.query(
      `
        UPDATE hierarchy.delivery_project_members AS m
        SET status = 'removed', is_dev_lead = FALSE, updated_at = NOW()
        FROM hierarchy.delivery_projects AS dp
        WHERE dp.id = m.delivery_project_id
          AND dp.group_id = $1
          AND m.user_id = $2
          AND m.status = 'active';
      `,
      [groupId, userId],
    );
    return result.rowCount ?? 0;
  }

  private toRecord(row: MemberRow): DeliveryProjectMemberRecord {
    return {
      id: row.id,
      deliveryProjectId: row.delivery_project_id,
      userId: row.user_id,
      memberKind: row.member_kind,
      isDevLead: row.is_dev_lead,
      status: row.status,
      addedBy: row.added_by,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      login: row.login ?? null,
      name: row.display_name ?? null,
      avatarUrl: row.avatar_url ?? null,
    };
  }
}
