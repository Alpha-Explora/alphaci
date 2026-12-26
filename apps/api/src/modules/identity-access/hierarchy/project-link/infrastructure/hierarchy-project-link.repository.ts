import { Injectable } from '@nestjs/common';

import { DatabaseService } from '#kernel/db/database.service';
import type { ProjectFolderLink } from '#kernel/ports/project-link.port';
import {
  ACTIVE_PROJECT_NAME_EXISTS_SQL,
  ProjectNameRequiredException,
  ProjectNameTakenException,
  projectNameLockKey,
} from '../../domain/project-name';

export interface LinkProjectInput {
  projectId: string;
  workspaceId: string;
  name: string;
  projectName?: string;
  repoFullName: string;
  visibility: 'private' | 'public';
  createdBy: string;
  projectStatus: string;
  deliveryProjectId?: string;
  origin?: 'created' | 'attached';
}

export interface LinkResult {
  repositoryId: string;
  deliveryProjectId: string;
}

const READY_PROJECT_STATUSES: ReadonlySet<string> = new Set([
  'provisioned',
  'connected',
]);

function linkedRepositoryStatus(projectStatus: string): 'active' | 'pending' {
  return READY_PROJECT_STATUSES.has(projectStatus) ? 'active' : 'pending';
}

@Injectable()
export class HierarchyProjectLinkRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async isTeamWorkspace(workspaceId: string): Promise<boolean> {
    const result = await this.databaseService.query<{ exists: boolean }>(
      `SELECT TRUE AS exists FROM orgs.workspaces WHERE id = $1 AND kind = 'team' LIMIT 1;`,
      [workspaceId],
    );
    return result.rows.length > 0;
  }

  async isProjectNameTaken(
    workspaceId: string,
    name: string,
  ): Promise<boolean> {
    const result = await this.databaseService.query(
      ACTIVE_PROJECT_NAME_EXISTS_SQL,
      [workspaceId, name],
    );
    return result.rows.length > 0;
  }

  async findLinkedRepositoryId(projectId: string): Promise<string | null> {
    const result = await this.databaseService.query<{ id: string }>(
      `SELECT id FROM hierarchy.repositories WHERE provisioned_project_id = $1 LIMIT 1;`,
      [projectId],
    );
    return result.rows[0]?.id ?? null;
  }

  async findProjectFolder(
    projectId: string,
  ): Promise<ProjectFolderLink | null> {
    return this.queryFolder(
      `
        SELECT dp.id AS delivery_project_id
        FROM hierarchy.repositories self
        JOIN hierarchy.delivery_projects dp ON dp.id = self.delivery_project_id
        WHERE self.provisioned_project_id = $1
      `,
      projectId,
    );
  }

  async listActiveDeliveryProjects(
    groupId: string,
  ): Promise<Array<{ id: string; name: string }>> {
    const result = await this.databaseService.query<{
      id: string;
      name: string;
    }>(
      `
        SELECT id, name FROM hierarchy.delivery_projects
        WHERE group_id = $1 AND status = 'active'
        ORDER BY created_at, id;
      `,
      [groupId],
    );
    return result.rows;
  }

  async listMembershipSummaries(
    deliveryProjectIds: readonly string[],
    viewerUserId: string,
  ): Promise<
    Array<{
      delivery_project_id: string;
      developers: string;
      qa: string;
      viewer_kind: 'developer' | 'qa' | null;
    }>
  > {
    if (deliveryProjectIds.length === 0) return [];
    const result = await this.databaseService.query<{
      delivery_project_id: string;
      developers: string;
      qa: string;
      viewer_kind: 'developer' | 'qa' | null;
    }>(
      `
        SELECT
          m.delivery_project_id,
          COUNT(*) FILTER (WHERE m.member_kind = 'developer') AS developers,
          COUNT(*) FILTER (WHERE m.member_kind = 'qa') AS qa,
          MAX(m.member_kind) FILTER (WHERE m.user_id::text = $2) AS viewer_kind
        FROM hierarchy.delivery_project_members m
        WHERE m.delivery_project_id = ANY($1::uuid[])
          AND m.status = 'active'
        GROUP BY m.delivery_project_id;
      `,
      [deliveryProjectIds, viewerUserId],
    );
    return result.rows;
  }

  async listLinkedRepositories(deliveryProjectIds: readonly string[]): Promise<
    Array<{
      delivery_project_id: string;
      project_id: string;
      repo_full_name: string;
    }>
  > {
    if (deliveryProjectIds.length === 0) return [];
    const result = await this.databaseService.query<{
      delivery_project_id: string;
      project_id: string;
      repo_full_name: string;
    }>(
      `
        SELECT
          r.delivery_project_id,
          r.provisioned_project_id AS project_id,
          r.repo_full_name
        FROM hierarchy.repositories r
        WHERE r.delivery_project_id = ANY($1::uuid[])
          AND r.status <> 'archived'
          AND r.provisioned_project_id IS NOT NULL
          AND r.repo_full_name IS NOT NULL
        ORDER BY r.created_at, r.id;
      `,
      [deliveryProjectIds],
    );
    return result.rows;
  }

  async listActiveMemberIds(deliveryProjectId: string): Promise<string[]> {
    const result = await this.databaseService.query<{ user_id: string }>(
      `SELECT user_id FROM hierarchy.delivery_project_members
       WHERE delivery_project_id = $1 AND status = 'active'`,
      [deliveryProjectId],
    );
    return result.rows.map((row) => row.user_id);
  }

  async findDeliveryProject(
    deliveryProjectId: string,
  ): Promise<ProjectFolderLink | null> {
    return this.queryFolder(
      `
        SELECT dp.id AS delivery_project_id
        FROM hierarchy.delivery_projects dp
        WHERE dp.id = $1
      `,
      deliveryProjectId,
    );
  }

  private async queryFolder(
    pickDeliveryProjectSql: string,
    param: string,
  ): Promise<ProjectFolderLink | null> {
    const result = await this.databaseService.query<{
      delivery_project_id: string;
      group_id: string;
      delivery_project_name: string;
      provisioned_project_id: string | null;
      repository_name: string | null;
      repo_full_name: string | null;
    }>(
      `
        SELECT
          dp.id    AS delivery_project_id,
          dp.group_id,
          dp.name  AS delivery_project_name,
          r.provisioned_project_id,
          r.name   AS repository_name,
          r.repo_full_name
        FROM (${pickDeliveryProjectSql}) picked
        JOIN hierarchy.delivery_projects dp ON dp.id = picked.delivery_project_id
        LEFT JOIN hierarchy.repositories r
          ON r.delivery_project_id = dp.id
         AND r.status <> 'archived'
        ORDER BY r.created_at, r.id;
      `,
      [param],
    );
    const first = result.rows[0];
    if (!first) return null;
    return {
      deliveryProjectId: first.delivery_project_id,
      groupId: first.group_id,
      name: first.delivery_project_name,
      repositories: result.rows
        .filter((row) => row.repository_name || row.repo_full_name)
        .map((row) => ({
          projectId: row.provisioned_project_id,
          name: row.repository_name ?? row.repo_full_name ?? '',
          repoFullName: row.repo_full_name,
        })),
    };
  }

  async findLinkedRepositoryAndDeliveryProject(
    projectId: string,
  ): Promise<LinkResult | null> {
    const result = await this.databaseService.query<{
      id: string;
      delivery_project_id: string;
    }>(
      `SELECT id, delivery_project_id FROM hierarchy.repositories WHERE provisioned_project_id = $1 LIMIT 1;`,
      [projectId],
    );
    const row = result.rows[0];
    return row
      ? { repositoryId: row.id, deliveryProjectId: row.delivery_project_id }
      : null;
  }

  async link(input: LinkProjectInput): Promise<LinkResult | null> {
    if (input.deliveryProjectId) {
      return this.linkRepositoryOnly(input.deliveryProjectId, input);
    }
    return this.linkNewChain(input);
  }

  private async linkRepositoryOnly(
    deliveryProjectId: string,
    input: LinkProjectInput,
  ): Promise<LinkResult | null> {
    const deliveryProject = await this.databaseService.query<{
      id: string;
      group_id: string;
      status: string;
    }>(
      `SELECT id, group_id, status FROM hierarchy.delivery_projects WHERE id = $1 LIMIT 1;`,
      [deliveryProjectId],
    );
    const row = deliveryProject.rows[0];
    if (!row || row.status !== 'active' || row.group_id !== input.workspaceId) {
      throw new Error(
        `Delivery project ${deliveryProjectId} is not an active delivery project in workspace ${input.workspaceId}`,
      );
    }

    const repository = await this.databaseService.query<{ id: string }>(
      `
        INSERT INTO hierarchy.repositories (
          delivery_project_id, group_id, name, repo_full_name,
          visibility, created_by, status, provisioned_project_id, origin
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        ON CONFLICT (provisioned_project_id) DO NOTHING
        RETURNING id;
      `,
      [
        deliveryProjectId,
        input.workspaceId,
        input.name,
        input.repoFullName,
        input.visibility,
        input.createdBy,
        linkedRepositoryStatus(input.projectStatus),
        input.projectId,
        input.origin ?? 'attached',
      ],
    );

    const repositoryId = repository.rows[0]?.id;
    if (!repositoryId) {
      return null;
    }

    return { repositoryId, deliveryProjectId };
  }

  private async linkNewChain(
    input: LinkProjectInput,
  ): Promise<LinkResult | null> {
    const chainName = input.projectName?.trim();
    if (!chainName) throw new ProjectNameRequiredException();
    let nameTaken = false;
    const result = await this.databaseService.withClient(async (client) => {
      await client.query('BEGIN');
      try {
        await client.query(
          `SELECT pg_advisory_xact_lock(hashtextextended($1, 0));`,
          [projectNameLockKey(input.workspaceId, chainName)],
        );
        const clash = await client.query(ACTIVE_PROJECT_NAME_EXISTS_SQL, [
          input.workspaceId,
          chainName,
        ]);
        if (clash.rows.length > 0) {
          await client.query('ROLLBACK');
          nameTaken = true;
          return null;
        }
        const system = await client.query<{ id: string }>(
          `
            INSERT INTO hierarchy.systems (group_id, name, owner_id, status)
            VALUES ($1, $2, $3, 'active')
            RETURNING id;
          `,
          [input.workspaceId, chainName, input.createdBy],
        );
        const systemId = system.rows[0]?.id;
        if (!systemId) throw new Error('System insert returned no row');

        const deliveryProject = await client.query<{ id: string }>(
          `
            INSERT INTO hierarchy.delivery_projects (system_id, group_id, name, manager_id, status)
            VALUES ($1, $2, $3, $4, 'active')
            RETURNING id;
          `,
          [systemId, input.workspaceId, chainName, input.createdBy],
        );
        const deliveryProjectId = deliveryProject.rows[0]?.id;
        if (!deliveryProjectId) {
          throw new Error('Delivery project insert returned no row');
        }

        const repository = await client.query<{ id: string }>(
          `
            INSERT INTO hierarchy.repositories (
              delivery_project_id, group_id, name, repo_full_name,
              visibility, created_by, status, provisioned_project_id, origin
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            ON CONFLICT (provisioned_project_id) DO NOTHING
            RETURNING id;
          `,
          [
            deliveryProjectId,
            input.workspaceId,
            input.name,
            input.repoFullName,
            input.visibility,
            input.createdBy,
            linkedRepositoryStatus(input.projectStatus),
            input.projectId,
            input.origin ?? 'attached',
          ],
        );

        const repositoryId = repository.rows[0]?.id;
        if (!repositoryId) {
          await client.query('ROLLBACK');
          return null;
        }

        await client.query('COMMIT');
        return { repositoryId, deliveryProjectId };
      } catch (error) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw error;
      }
    });
    if (nameTaken) throw new ProjectNameTakenException(chainName);
    return result;
  }
}
