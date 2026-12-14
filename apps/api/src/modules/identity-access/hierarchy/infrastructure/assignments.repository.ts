import { Injectable } from '@nestjs/common';

import { DatabaseService, type SqlExecutor } from '#kernel/db/database.service';
import {
  OutboxRepository,
  type OutboxEventInput,
} from '#kernel/events/outbox.repository';
import type {
  AssignmentStatus,
  DesiredState,
  EffectiveState,
} from '../domain/hierarchy.types';

export interface AssignmentRecord {
  id: string;
  repositoryId: string;
  userId: string;
  accessLevel: 'write';
  desiredState: DesiredState;
  effectiveState: EffectiveState;
  status: AssignmentStatus;
  assignedBy: string;
  createdAt: string;
  updatedAt: string;
}

interface AssignmentRow {
  id: string;
  repository_id: string;
  user_id: string;
  access_level: 'write';
  desired_state: DesiredState;
  effective_state: EffectiveState;
  status: AssignmentStatus;
  assigned_by: string;
  created_at: string;
  updated_at: string;
}

@Injectable()
export class AssignmentsRepository {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly outboxRepository: OutboxRepository,
  ) {}

  async createOrReset(input: {
    repositoryId: string;
    userId: string;
    assignedBy: string;
  }): Promise<AssignmentRecord> {
    return this.createOrResetWithClient(this.databaseService, input);
  }

  async createOrResetWithClient(
    client: SqlExecutor,
    input: {
      repositoryId: string;
      userId: string;
      assignedBy: string;
    },
  ): Promise<AssignmentRecord> {
    const result = await client.query<AssignmentRow>(
      `
        INSERT INTO hierarchy.repository_assignments (
          repository_id, user_id, access_level, desired_state, effective_state, status, assigned_by
        )
        VALUES ($1, $2, 'write', 'assigned', 'pending', 'pending', $3)
        ON CONFLICT (repository_id, user_id)
        DO UPDATE SET
          desired_state = 'assigned',
          effective_state = 'pending',
          status = 'pending',
          assigned_by = EXCLUDED.assigned_by,
          updated_at = NOW()
        RETURNING id, repository_id, user_id, access_level, desired_state, effective_state, status, assigned_by, created_at, updated_at;
      `,
      [input.repositoryId, input.userId, input.assignedBy],
    );
    const row = result.rows[0];
    if (!row) throw new Error('Assignment insert did not return a row');
    return this.toRecord(row);
  }

  async findById(assignmentId: string): Promise<AssignmentRecord | null> {
    const result = await this.databaseService.query<AssignmentRow>(
      `
        SELECT id, repository_id, user_id, access_level, desired_state, effective_state, status, assigned_by, created_at, updated_at
        FROM hierarchy.repository_assignments
        WHERE id = $1;
      `,
      [assignmentId],
    );
    const row = result.rows[0];
    return row ? this.toRecord(row) : null;
  }

  async findActiveForUserAndRepository(
    repositoryId: string,
    userId: string,
  ): Promise<AssignmentRecord | null> {
    const result = await this.databaseService.query<AssignmentRow>(
      `
        SELECT id, repository_id, user_id, access_level, desired_state, effective_state, status, assigned_by, created_at, updated_at
        FROM hierarchy.repository_assignments
        WHERE repository_id = $1 AND user_id = $2 AND status = 'active' AND effective_state = 'active';
      `,
      [repositoryId, userId],
    );
    const row = result.rows[0];
    return row ? this.toRecord(row) : null;
  }

  async listByRepository(repositoryId: string): Promise<AssignmentRecord[]> {
    const result = await this.databaseService.query<AssignmentRow>(
      `
        SELECT id, repository_id, user_id, access_level, desired_state, effective_state, status, assigned_by, created_at, updated_at
        FROM hierarchy.repository_assignments
        WHERE repository_id = $1
        ORDER BY created_at ASC;
      `,
      [repositoryId],
    );
    return result.rows.map((row) => this.toRecord(row));
  }

  async listAssignedPeopleForRepository(repositoryId: string): Promise<
    Array<{
      assignmentId: string;
      userId: string;
      login: string | null;
      name: string | null;
    }>
  > {
    const result = await this.databaseService.query<{
      id: string;
      user_id: string;
      login: string | null;
      display_name: string | null;
    }>(
      `
        SELECT a.id, a.user_id, u.login, u.display_name
        FROM hierarchy.repository_assignments AS a
        LEFT JOIN identity.app_users AS u ON u.id = a.user_id
        WHERE a.repository_id = $1
          AND a.desired_state = 'assigned'
        ORDER BY lower(coalesce(u.display_name, u.login, '')), a.created_at ASC;
      `,
      [repositoryId],
    );
    return result.rows.map((row) => ({
      assignmentId: row.id,
      userId: row.user_id,
      login: row.login,
      name: row.display_name ?? row.login,
    }));
  }

  async listAssignedByUserWithinGroup(
    groupId: string,
    userId: string,
  ): Promise<AssignmentRecord[]> {
    return this.listAssignedByUserWithinGroupWithClient(
      this.databaseService,
      groupId,
      userId,
    );
  }

  async listAssignedByUserWithinGroupWithClient(
    client: SqlExecutor,
    groupId: string,
    userId: string,
  ): Promise<AssignmentRecord[]> {
    const result = await client.query<AssignmentRow>(
      `
        SELECT a.id, a.repository_id, a.user_id, a.access_level, a.desired_state, a.effective_state, a.status, a.assigned_by, a.created_at, a.updated_at
        FROM hierarchy.repository_assignments AS a
        JOIN hierarchy.repositories AS r ON r.id = a.repository_id
        WHERE r.group_id = $1
          AND a.user_id = $2
          AND a.desired_state = 'assigned';
      `,
      [groupId, userId],
    );
    return result.rows.map((row) => this.toRecord(row));
  }

  async listLiveRepositoryIdsForUserWithClient(
    client: SqlExecutor,
    userId: string,
    repositoryIds: string[],
  ): Promise<Set<string>> {
    if (repositoryIds.length === 0) return new Set();
    const result = await client.query<{ repository_id: string }>(
      `
        SELECT repository_id
        FROM hierarchy.repository_assignments
        WHERE user_id = $1
          AND repository_id = ANY($2::uuid[])
          AND desired_state = 'assigned'
          AND effective_state IN ('pending', 'active');
      `,
      [userId, repositoryIds],
    );
    return new Set(result.rows.map((row) => row.repository_id));
  }

  async listAssignedForUserInDeliveryProjectWithClient(
    client: SqlExecutor,
    deliveryProjectId: string,
    userId: string,
  ): Promise<
    Array<{ assignmentId: string; repositoryCreatedBy: string | null }>
  > {
    const result = await client.query<{
      id: string;
      created_by: string | null;
    }>(
      `
        SELECT a.id, r.created_by
        FROM hierarchy.repository_assignments AS a
        JOIN hierarchy.repositories AS r ON r.id = a.repository_id
        WHERE r.delivery_project_id = $1
          AND a.user_id = $2
          AND a.desired_state = 'assigned';
      `,
      [deliveryProjectId, userId],
    );
    return result.rows.map((row) => ({
      assignmentId: row.id,
      repositoryCreatedBy: row.created_by,
    }));
  }

  async listActiveOrPendingForUser(
    userId: string,
  ): Promise<AssignmentRecord[]> {
    const result = await this.databaseService.query<AssignmentRow>(
      `
        SELECT id, repository_id, user_id, access_level, desired_state, effective_state, status, assigned_by, created_at, updated_at
        FROM hierarchy.repository_assignments
        WHERE user_id = $1 AND status IN ('active', 'pending')
        ORDER BY created_at DESC;
      `,
      [userId],
    );
    return result.rows.map((row) => this.toRecord(row));
  }

  async listActiveOrPendingForUserWithRepository(userId: string): Promise<
    Array<{
      assignmentId: string;
      repositoryId: string;
      repositoryName: string;
      repoFullName: string | null;
      htmlUrl: string | null;
      deliveryProjectId: string | null;
      deliveryProjectName: string | null;
      systemId: string | null;
      systemName: string | null;
      groupId: string | null;
      groupName: string | null;
      status: AssignmentStatus;
      effectiveState: EffectiveState;
      accessLevel: 'write';
      updatedAt: string;
    }>
  > {
    const result = await this.databaseService.query<{
      assignment_id: string;
      repository_id: string;
      repository_name: string;
      repo_full_name: string | null;
      delivery_project_id: string | null;
      delivery_project_name: string | null;
      system_id: string | null;
      system_name: string | null;
      group_id: string | null;
      group_name: string | null;
      status: AssignmentStatus;
      effective_state: EffectiveState;
      access_level: 'write';
      updated_at: string;
    }>(
      `
        SELECT
          a.id AS assignment_id, a.repository_id, a.status, a.effective_state, a.access_level, a.updated_at,
          r.name AS repository_name, r.repo_full_name,
          dp.id AS delivery_project_id, dp.name AS delivery_project_name,
          s.id AS system_id, s.name AS system_name,
          w.id AS group_id, w.name AS group_name
        FROM hierarchy.repository_assignments AS a
        JOIN hierarchy.repositories AS r ON r.id = a.repository_id
        LEFT JOIN hierarchy.delivery_projects AS dp ON dp.id = r.delivery_project_id
        LEFT JOIN hierarchy.systems AS s ON s.id = dp.system_id
        LEFT JOIN orgs.workspaces AS w ON w.id = r.group_id
        WHERE a.user_id = $1 AND a.status IN ('active', 'pending')
        ORDER BY a.created_at DESC;
      `,
      [userId],
    );
    return result.rows.map((row) => ({
      assignmentId: row.assignment_id,
      repositoryId: row.repository_id,
      repositoryName: row.repository_name,
      repoFullName: row.repo_full_name,
      htmlUrl: row.repo_full_name
        ? `https://github.com/${row.repo_full_name}`
        : null,
      deliveryProjectId: row.delivery_project_id,
      deliveryProjectName: row.delivery_project_name,
      systemId: row.system_id,
      systemName: row.system_name,
      groupId: row.group_id,
      groupName: row.group_name,
      status: row.status,
      effectiveState: row.effective_state,
      accessLevel: row.access_level,
      updatedAt: row.updated_at,
    }));
  }

  async setDesiredUnassigned(
    assignmentId: string,
    outboxEvent?: OutboxEventInput,
  ): Promise<AssignmentRecord | null> {
    if (outboxEvent) {
      return this.databaseService.withTransaction(async (client) => {
        const record = await this.setDesiredUnassignedWithClient(
          client,
          assignmentId,
        );
        if (record) {
          await this.outboxRepository.publishInTransaction(client, outboxEvent);
        }
        return record;
      });
    }

    return this.setDesiredUnassignedWithClient(
      this.databaseService,
      assignmentId,
    );
  }

  async setDesiredUnassignedWithClient(
    client: SqlExecutor,
    assignmentId: string,
  ): Promise<AssignmentRecord | null> {
    const result = await client.query<AssignmentRow>(
      `
        WITH fresh_retry_budget AS (
          UPDATE hierarchy.github_access_sync
          SET retry_count = 0, last_error = NULL, updated_at = NOW()
          WHERE assignment_id = $1
        )
        UPDATE hierarchy.repository_assignments
        SET desired_state = 'unassigned', effective_state = 'revoking', updated_at = NOW()
        WHERE id = $1
        RETURNING id, repository_id, user_id, access_level, desired_state, effective_state, status, assigned_by, created_at, updated_at;
      `,
      [assignmentId],
    );
    const row = result.rows[0];
    return row ? this.toRecord(row) : null;
  }

  async markGrantVerified(
    assignmentId: string,
  ): Promise<AssignmentRecord | null> {
    const result = await this.databaseService.query<AssignmentRow>(
      `
        UPDATE hierarchy.repository_assignments
        SET effective_state = 'active', status = 'active', updated_at = NOW()
        WHERE id = $1
        RETURNING id, repository_id, user_id, access_level, desired_state, effective_state, status, assigned_by, created_at, updated_at;
      `,
      [assignmentId],
    );
    const row = result.rows[0];
    return row ? this.toRecord(row) : null;
  }

  async markGrantFailed(
    assignmentId: string,
  ): Promise<AssignmentRecord | null> {
    const result = await this.databaseService.query<AssignmentRow>(
      `
        UPDATE hierarchy.repository_assignments
        SET effective_state = 'failed', status = 'failed', updated_at = NOW()
        WHERE id = $1
        RETURNING id, repository_id, user_id, access_level, desired_state, effective_state, status, assigned_by, created_at, updated_at;
      `,
      [assignmentId],
    );
    const row = result.rows[0];
    return row ? this.toRecord(row) : null;
  }

  async markRevokeVerified(
    assignmentId: string,
  ): Promise<AssignmentRecord | null> {
    const result = await this.databaseService.query<AssignmentRow>(
      `
        UPDATE hierarchy.repository_assignments
        SET effective_state = 'revoked', status = 'revoked', updated_at = NOW()
        WHERE id = $1
        RETURNING id, repository_id, user_id, access_level, desired_state, effective_state, status, assigned_by, created_at, updated_at;
      `,
      [assignmentId],
    );
    const row = result.rows[0];
    return row ? this.toRecord(row) : null;
  }

  async markRevokeFailed(
    assignmentId: string,
  ): Promise<AssignmentRecord | null> {
    const result = await this.databaseService.query<AssignmentRow>(
      `
        UPDATE hierarchy.repository_assignments
        SET updated_at = NOW()
        WHERE id = $1
        RETURNING id, repository_id, user_id, access_level, desired_state, effective_state, status, assigned_by, created_at, updated_at;
      `,
      [assignmentId],
    );
    const row = result.rows[0];
    return row ? this.toRecord(row) : null;
  }

  private toRecord(row: AssignmentRow): AssignmentRecord {
    return {
      id: row.id,
      repositoryId: row.repository_id,
      userId: row.user_id,
      accessLevel: row.access_level,
      desiredState: row.desired_state,
      effectiveState: row.effective_state,
      status: row.status,
      assignedBy: row.assigned_by,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }
}
