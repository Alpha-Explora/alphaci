import { createHash } from 'node:crypto';

import { Injectable, Logger } from '@nestjs/common';

import { DatabaseService } from '#kernel/db/database.service';
import type { AppRoleLookup } from '#kernel/ports/app-role.port';
import type { PlatformAppRole } from '#kernel/ports/platform-admin.port';
import {
  parseSpecialAccess,
  type SpecialAccess,
} from '#kernel/rules/special-access.rules';
import type { ProjectVisibilityLookup } from '#kernel/ports/project-visibility.port';
import type {
  ProjectEnvironmentInput,
  ProjectEnvironmentRecord,
} from '../domain/project-environment.policy';

function projectVisibilitySql(userParam: string): string {
  return `
    EXISTS (SELECT 1 FROM identity.app_users vu
             WHERE vu.id = ${userParam} AND vu.app_role = 'admin')
    OR EXISTS (SELECT 1 FROM identity.platform_admins vpa
                WHERE vpa.user_id = ${userParam})
    OR pp.user_id = ${userParam}
    OR EXISTS (
      SELECT 1 FROM orgs.workspace_members vm
       WHERE vm.workspace_id = pp.workspace_id
         AND vm.user_id = ${userParam}
         AND vm.member_status = 'active'
    )
    OR EXISTS (
      SELECT 1
        FROM hierarchy.repositories vhr
        JOIN hierarchy.repository_assignments vra ON vra.repository_id = vhr.id
       WHERE vhr.provisioned_project_id = pp.id
         AND vra.user_id = ${userParam}
         AND vra.status IN ('active', 'pending')
    )`;
}

export interface WorkspaceProjectSummaryRow {
  id: string;
  repo_full_name: string | null;
  service_name: string | null;
  repo_name: string | null;
  repo_shape: string | null;
  project_type_id: string | null;
  status: string;
}

import type { ProvisionedProjectStatus } from '@alphaci/api-contracts';

export type { ProvisionedProjectStatus } from '@alphaci/api-contracts';

export interface ProvisionedProjectRow {
  id: string;
  user_id: string;
  repo_full_name: string;
  template_id: string;
  service_name: string;
  workflow_path: string;
  status: ProvisionedProjectStatus;
  github_commit_sha: string | null;
  github_commit_url: string | null;
  failure_reason: string | null;
  repo_url: string | null;
  visibility: string | null;
  repo_shape: string | null;
  project_type_id: string | null;
  workflow_recipe_id: string | null;
  project_options: Record<string, unknown> | null;
  workspace_id?: string | null;
  is_example?: boolean;
  is_owner?: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreateProvisionedProjectInput {
  userId: string;
  repoFullName: string;
  templateId: string;
  serviceName: string;
  workflowPath: string;
  status: ProvisionedProjectStatus;
  githubCommitSha?: string | null;
  githubCommitUrl?: string | null;
  failureReason?: string | null;
  repoUrl?: string | null;
  visibility?: string | null;
  repoShape?: string | null;
  projectTypeId?: string | null;
  workflowRecipeId?: string | null;
  projectOptions?: Record<string, unknown> | null;
  workflowSha256?: string | null;
  workspaceId?: string | null;
}

@Injectable()
export class ProjectsRepository
  implements ProjectVisibilityLookup, AppRoleLookup
{
  private readonly logger = new Logger(ProjectsRepository.name);

  constructor(private readonly databaseService: DatabaseService) {}

  async create(
    data: CreateProvisionedProjectInput,
  ): Promise<ProvisionedProjectRow> {
    const query = `
      INSERT INTO projects.provisioned_projects (
        user_id,
        repo_full_name,
        template_id,
        service_name,
        workflow_path,
        workflow_sha256,
        workflow_content_sha,
        status,
        github_commit_sha,
        github_commit_url,
        failure_reason,
        metadata,
        provisioned_at,
        failed_at,
        owner_login,
        repo_name,
        github_repository_url,
        visibility,
        repo_shape,
        project_type_id,
        workflow_recipe_id,
        workflow_template_id,
        project_options,
        workspace_id,
        is_example
      )
      VALUES (
        $1, $2, $3, $4, $5,
        $6, $7, $8, $9, $10,
        $11, $12, $13, $14, $15,
        $16, $17, $18, $19, $20,
        $21, $22, $23, $24, $25
      )
      RETURNING
        id,
        user_id,
        repo_full_name,
        template_id,
        service_name,
        workflow_path,
        status,
        github_commit_sha,
        github_commit_url,
        failure_reason,
        github_repository_url AS repo_url,
        visibility,
        repo_shape,
        project_type_id,
        workflow_recipe_id,
        project_options,
        workspace_id,
        is_example,
        created_at,
        updated_at;
    `;
    const result = await this.databaseService.query<ProvisionedProjectRow>(
      query,
      this.toCreateParams(data),
    );

    const row = result.rows[0];
    if (!row) {
      throw new Error('provisioned_projects INSERT returned no row');
    }

    return row;
  }

  async createProjectEnvironments(
    projectId: string,
    environments: ProjectEnvironmentInput[],
  ): Promise<ProjectEnvironmentRecord[]> {
    if (environments.length === 0) return [];
    const result = await this.databaseService.query<ProjectEnvironmentRecord>(
      `
        INSERT INTO projects.project_environments (
          project_id, slug, display_name, position, source_branch, role, auto_deploy
        )
        SELECT $1, input.slug, input.display_name, input.ordinality - 1,
               input.source_branch, input.role, input.ordinality = 1
        FROM unnest($2::text[], $3::text[], $4::text[], $5::text[])
          WITH ORDINALITY AS input(slug, display_name, source_branch, role, ordinality)
        RETURNING id, slug, display_name AS "displayName", position,
                  source_branch AS "sourceBranch", role, auto_deploy AS "autoDeploy";
      `,
      [
        projectId,
        environments.map((environment) => environment.slug),
        environments.map((environment) => environment.displayName.trim()),
        environments.map((environment) => environment.sourceBranch.trim()),
        environments.map((environment) => environment.role),
      ],
    );
    return result.rows;
  }

  async listProjectEnvironments(
    projectId: string,
  ): Promise<ProjectEnvironmentRecord[]> {
    const result = await this.databaseService.query<ProjectEnvironmentRecord>(
      `
        SELECT id, slug, display_name AS "displayName", position,
               source_branch AS "sourceBranch", role, auto_deploy AS "autoDeploy"
        FROM projects.project_environments
        WHERE project_id = $1
        ORDER BY position ASC;
      `,
      [projectId],
    );
    return result.rows;
  }

  async appendProjectEnvironment(
    projectId: string,
    environment: ProjectEnvironmentInput,
  ): Promise<ProjectEnvironmentRecord> {
    const result = await this.databaseService.query<ProjectEnvironmentRecord>(
      `
        INSERT INTO projects.project_environments (
          project_id, slug, display_name, position, source_branch, role, auto_deploy
        )
        SELECT $1, $2, $3, COALESCE(MAX(position) + 1, 0), $4, $5,
               COALESCE(MAX(position) + 1, 0) = 0
        FROM projects.project_environments
        WHERE project_id = $1
        RETURNING id, slug, display_name AS "displayName", position,
                  source_branch AS "sourceBranch", role, auto_deploy AS "autoDeploy";
      `,
      [
        projectId,
        environment.slug,
        environment.displayName.trim(),
        environment.sourceBranch.trim(),
        environment.role,
      ],
    );
    const row = result.rows[0];
    if (!row) throw new Error('project_environments INSERT returned no row');
    return row;
  }

  async renameProjectEnvironment(
    projectId: string,
    environmentId: string,
    displayName: string,
    branch?: { previous: string; next: string },
  ): Promise<ProjectEnvironmentRecord | null> {
    const result = await this.databaseService.query<ProjectEnvironmentRecord>(
      `
        UPDATE projects.project_environments
        SET display_name = $3, source_branch = COALESCE($4, source_branch), updated_at = NOW()
        WHERE project_id = $1 AND id = $2
          AND ($4::text IS NULL OR source_branch = $5)
        RETURNING id, slug, display_name AS "displayName", position,
                  source_branch AS "sourceBranch", role, auto_deploy AS "autoDeploy";
      `,
      [
        projectId,
        environmentId,
        displayName.trim(),
        branch?.next ?? null,
        branch?.previous ?? null,
      ],
    );
    return result.rows[0] ?? null;
  }

  private toCreateParams(data: CreateProvisionedProjectInput): unknown[] {
    const { ownerLogin, repoName } = this.splitRepoFullName(data.repoFullName);
    const workflowSha256 =
      data.workflowSha256 ?? this.computeWorkflowHash(data);
    const projectOptions = data.projectOptions ?? {};
    const metadata = {
      repoUrl: data.repoUrl ?? null,
      projectOptions,
    };
    const [provisionedAt, failedAt] = this.toCreateStatusTimestamps(
      data.status,
    );

    return [
      data.userId,
      data.repoFullName,
      data.templateId,
      data.serviceName,
      data.workflowPath,
      workflowSha256,
      data.githubCommitSha ?? null,
      data.status,
      data.githubCommitSha ?? null,
      data.githubCommitUrl ?? null,
      data.failureReason ?? null,
      JSON.stringify(metadata),
      provisionedAt,
      failedAt,
      ownerLogin,
      repoName,
      data.repoUrl ?? null,
      data.visibility ?? null,
      data.repoShape ?? null,
      data.projectTypeId ?? null,
      data.workflowRecipeId ?? null,
      data.templateId,
      JSON.stringify(projectOptions),
      data.workspaceId ?? null,
      false,
    ];
  }

  private toCreateStatusTimestamps(
    status: ProvisionedProjectStatus,
  ): [string | null, string | null] {
    return [
      status === 'provisioned' ? new Date().toISOString() : null,
      status === 'failed' ? new Date().toISOString() : null,
    ];
  }

  async listByUser(
    userId: string,
    limit = 50,
    workspaceId?: string | null,
  ): Promise<ProvisionedProjectRow[]> {
    const safeLimit = Number.isFinite(limit)
      ? Math.max(1, Math.min(100, Math.trunc(limit)))
      : 25;

    const workspaceFilter = workspaceId ? 'AND pp.workspace_id = $3' : '';
    const values = workspaceId
      ? [userId, safeLimit, workspaceId]
      : [userId, safeLimit];

    const result = await this.databaseService.query<ProvisionedProjectRow>(
      `
        SELECT
          pp.id,
          pp.user_id,
          pp.repo_full_name,
          pp.template_id,
          pp.service_name,
          pp.workflow_path,
          pp.status,
          pp.github_commit_sha,
          pp.github_commit_url,
          pp.failure_reason,
          pp.github_repository_url AS repo_url,
          pp.visibility,
          pp.repo_shape,
          pp.project_type_id,
          pp.workflow_recipe_id,
          pp.project_options,
          pp.workspace_id,
          pp.is_example,
          (pp.user_id = $1) AS is_owner,
          pp.created_at,
          pp.updated_at
        FROM projects.provisioned_projects AS pp
        WHERE (${projectVisibilitySql('$1')})
        ${workspaceFilter}
        ORDER BY pp.created_at DESC
        LIMIT $2;
      `,
      values,
    );

    return result.rows;
  }

  async canCreateInWorkspace(
    userId: string,
    workspaceId: string,
  ): Promise<boolean> {
    const result = await this.databaseService.query<{ allowed: boolean }>(
      `
        SELECT (
          EXISTS (
            SELECT 1 FROM orgs.workspace_members m
             WHERE m.workspace_id = $2 AND m.user_id = $1
               AND m.member_status = 'active'
          )
          OR EXISTS (SELECT 1 FROM identity.app_users u
                      WHERE u.id = $1 AND u.app_role = 'admin')
          OR EXISTS (SELECT 1 FROM identity.platform_admins pa
                      WHERE pa.user_id = $1)
        ) AS allowed;
      `,
      [userId, workspaceId],
    );
    return result.rows[0]?.allowed ?? false;
  }

  async listAdminGithubLogins(): Promise<string[]> {
    const result = await this.databaseService.query<{ login: string }>(
      `
        SELECT DISTINCT u.login
          FROM identity.app_users u
          LEFT JOIN identity.platform_admins pa ON pa.user_id = u.id
         WHERE (u.app_role = 'admin' OR pa.user_id IS NOT NULL)
           AND u.archived_at IS NULL
           AND u.github_user_id IS NOT NULL
         ORDER BY u.login;
      `,
    );
    return result.rows.map((row) => row.login);
  }

  async findAppRole(userId: string): Promise<PlatformAppRole> {
    const result = await this.databaseService.query<{
      app_role: PlatformAppRole;
    }>(
      `
        SELECT (
          CASE
            WHEN EXISTS (
              SELECT 1 FROM identity.platform_admins pa WHERE pa.user_id = $1
            ) THEN 'admin'
            ELSE COALESCE(
              (SELECT u.app_role FROM identity.app_users u WHERE u.id = $1),
              'member'
            )
          END
        ) AS app_role;
      `,
      [userId],
    );
    return result.rows[0]?.app_role ?? 'member';
  }

  async findSpecialAccess(userId: string): Promise<SpecialAccess[]> {
    const result = await this.databaseService.query<{
      special_access: string[] | null;
    }>(`SELECT special_access FROM identity.app_users WHERE id = $1 LIMIT 1;`, [
      userId,
    ]);
    return parseSpecialAccess(result.rows[0]?.special_access ?? []);
  }

  async listWorkspaceLeadIds(workspaceId: string): Promise<string[]> {
    const result = await this.databaseService.query<{ id: string }>(
      `
        SELECT DISTINCT u.id
        FROM orgs.workspace_members m
        JOIN identity.app_users u ON u.id = m.user_id
        WHERE m.workspace_id = $1
          AND m.member_status = 'active'
          AND u.app_role = 'lead';
      `,
      [workspaceId],
    );
    return result.rows.map((row) => row.id);
  }

  async listWorkspaceLeadAndDeveloperIds(
    workspaceId: string,
  ): Promise<string[]> {
    const result = await this.databaseService.query<{ id: string }>(
      `
        SELECT DISTINCT u.id
        FROM orgs.workspace_members m
        JOIN identity.app_users u ON u.id = m.user_id
        WHERE m.workspace_id = $1
          AND m.member_status = 'active'
          AND u.app_role IN ('lead', 'member');
      `,
      [workspaceId],
    );
    return result.rows.map((row) => row.id);
  }

  async listWorkspaceMembers(
    workspaceId: string,
  ): Promise<
    Array<{ id: string; login: string | null; role: PlatformAppRole }>
  > {
    const result = await this.databaseService.query<{
      id: string;
      login: string | null;
      role: PlatformAppRole;
    }>(
      `
        SELECT DISTINCT u.id, u.login, CASE WHEN pa.user_id IS NOT NULL THEN 'admin' ELSE u.app_role END AS role
        FROM orgs.workspace_members m
        JOIN identity.app_users u ON u.id = m.user_id
        LEFT JOIN identity.platform_admins pa ON pa.user_id = u.id
        WHERE m.workspace_id = $1
          AND m.member_status = 'active'
          AND u.app_role IN ('lead', 'member', 'qa', 'admin')
          AND u.archived_at IS NULL
        ORDER BY u.login;
      `,
      [workspaceId],
    );
    return result.rows;
  }

  async findOwnerId(projectId: string): Promise<string | null> {
    const result = await this.databaseService.query<{ user_id: string }>(
      `SELECT user_id FROM projects.provisioned_projects WHERE id = $1 LIMIT 1;`,
      [projectId],
    );
    return result.rows[0]?.user_id ?? null;
  }

  async findUserLogin(userId: string): Promise<string | null> {
    const result = await this.databaseService.query<{ login: string }>(
      `SELECT login FROM identity.app_users WHERE id = $1 LIMIT 1;`,
      [userId],
    );
    return result.rows[0]?.login ?? null;
  }

  async listWorkspaceProjectSummaries(workspaceId: string): Promise<
    Array<{
      id: string;
      repo_full_name: string | null;
      service_name: string | null;
      repo_name: string | null;
      repo_shape: string | null;
      project_type_id: string | null;
      status: string;
    }>
  > {
    const result = await this.databaseService.query<{
      id: string;
      repo_full_name: string | null;
      service_name: string | null;
      repo_name: string | null;
      repo_shape: string | null;
      project_type_id: string | null;
      status: string;
    }>(
      `
        SELECT id, repo_full_name, service_name, repo_name, repo_shape, project_type_id, status
        FROM projects.provisioned_projects
        WHERE workspace_id = $1
        ORDER BY created_at ASC
        LIMIT 500;
      `,
      [workspaceId],
    );
    return result.rows;
  }

  async listVisibleSummariesByIds(
    ids: string[],
    userId: string,
  ): Promise<WorkspaceProjectSummaryRow[]> {
    if (ids.length === 0) return [];
    const result = await this.databaseService.query<WorkspaceProjectSummaryRow>(
      `
        SELECT pp.id, pp.repo_full_name, pp.service_name, pp.repo_name,
               pp.repo_shape, pp.project_type_id, pp.status
        FROM projects.provisioned_projects AS pp
        WHERE pp.id = ANY($1::uuid[])
          AND (${projectVisibilitySql('$2')});
      `,
      [ids, userId],
    );
    return result.rows;
  }

  async findByIdAndUser(
    id: string,
    userId: string,
    allowedRoles?: string[],
  ): Promise<ProvisionedProjectRow | null> {
    const result = await this.databaseService.query<ProvisionedProjectRow>(
      `
        SELECT
          pp.id,
          pp.user_id,
          pp.repo_full_name,
          pp.template_id,
          pp.service_name,
          pp.workflow_path,
          pp.status,
          pp.github_commit_sha,
          pp.github_commit_url,
          pp.failure_reason,
          pp.github_repository_url AS repo_url,
          pp.visibility,
          pp.repo_shape,
          pp.project_type_id,
          pp.workflow_recipe_id,
          pp.project_options,
          pp.workspace_id,
          pp.is_example,
          pp.created_at,
          pp.updated_at
        FROM projects.provisioned_projects AS pp
        WHERE pp.id = $1
          AND (
            CASE WHEN $3::text[] IS NOT NULL THEN
              -- Restricted mode (e.g. destructive delete): owner OR a workspace
              -- member holding one of the explicitly allowed roles. Unchanged.
              pp.user_id = $2
              OR EXISTS (
                SELECT 1
                FROM orgs.workspace_members AS member
                WHERE member.workspace_id = pp.workspace_id
                  AND member.user_id = $2
                  AND member.role = ANY($3::text[])
              )
            ELSE
              -- Default read: same role-aware visibility as the dashboard list
              -- (global admin / owner / group manager / assigned member).
              ${projectVisibilitySql('$2')}
            END
          )
        LIMIT 1;
      `,
      [id, userId, allowedRoles ?? null],
    );

    return result.rows[0] ?? null;
  }

  async listVisibleReportProjects(
    userId: string,
    workspaceId?: string,
    repoFullName?: string,
  ): Promise<string[]> {
    const result = await this.databaseService.query<{ id: string }>(
      `
        SELECT pp.id
        FROM projects.provisioned_projects AS pp
        WHERE pp.status = 'provisioned'
          AND pp.repo_full_name IS NOT NULL
          AND ($2::uuid IS NULL OR pp.workspace_id = $2::uuid)
          AND ($3::text IS NULL OR lower(pp.repo_full_name) = lower($3))
          AND (${projectVisibilitySql('$1')});
      `,
      [userId, workspaceId ?? null, repoFullName ?? null],
    );
    return result.rows.map((r) => r.id);
  }

  async listVisibleProvisioned(
    userId: string,
  ): Promise<
    Array<{ id: string; repo_full_name: string; workspace_id: string | null }>
  > {
    const result = await this.databaseService.query<{
      id: string;
      repo_full_name: string;
      workspace_id: string | null;
    }>(
      `
        SELECT pp.id, pp.repo_full_name, pp.workspace_id
        FROM projects.provisioned_projects AS pp
        WHERE pp.status = 'provisioned'
          AND pp.repo_full_name IS NOT NULL
          AND (${projectVisibilitySql('$1')})
        ORDER BY lower(pp.repo_full_name), pp.created_at;
      `,
      [userId],
    );
    return result.rows;
  }

  async existsById(id: string): Promise<boolean> {
    const result = await this.databaseService.query<{ found: 1 }>(
      `
        SELECT 1 AS found
        FROM projects.provisioned_projects
        WHERE id = $1
        LIMIT 1;
      `,
      [id],
    );
    return result.rows.length > 0;
  }

  async updateStatus(
    id: string,
    status: ProvisionedProjectStatus,
    commitSha?: string | null,
    commitUrl?: string | null,
    failureReason?: string | null,
  ): Promise<void> {
    await this.databaseService.query(
      `
        UPDATE projects.provisioned_projects
        SET
          status             = $2,
          github_commit_sha  = COALESCE($3, github_commit_sha),
          github_commit_url  = COALESCE($4, github_commit_url),
          failure_reason     = COALESCE($5, failure_reason),
          updated_at         = NOW()
        WHERE id = $1;
      `,
      [id, status, commitSha ?? null, commitUrl ?? null, failureReason ?? null],
    );
  }

  async deleteByIdAndUser(
    id: string,
    userId: string,
    allowedRoles?: string[],
  ): Promise<boolean> {
    const result = await this.databaseService.query<{ id: string }>(
      `
        DELETE FROM projects.provisioned_projects AS pp
        WHERE pp.id = $1
          AND (
            CASE WHEN $3::text[] IS NULL THEN
              ${projectVisibilitySql('$2')}
            ELSE
              pp.user_id = $2
              OR EXISTS (
                SELECT 1
                FROM orgs.workspace_members AS member
                WHERE member.workspace_id = pp.workspace_id
                  AND member.user_id = $2
                  AND member.member_status = 'active'
                  AND member.role = ANY($3::text[])
              )
            END
          )
        RETURNING id;
      `,
      [id, userId, allowedRoles ?? null],
    );
    return (result.rowCount ?? 0) > 0;
  }

  async markOrphaned(ids: string[], userId: string): Promise<number> {
    if (ids.length === 0) return 0;

    const placeholders = ids.map((_, i) => `$${i + 2}`).join(', ');

    const result = await this.databaseService.query(
      `
        UPDATE projects.provisioned_projects
        SET status = 'orphaned', updated_at = NOW()
        WHERE (
            user_id = $1
            OR EXISTS (
              SELECT 1
              FROM orgs.workspace_members AS member
              WHERE member.workspace_id = projects.provisioned_projects.workspace_id
                AND member.user_id = $1
                AND member.role IN ('admin', 'delegated_lead', 'member')
                AND member.member_status = 'active'
            )
          )
          AND id = ANY(ARRAY[${placeholders}]::uuid[])
          AND status <> 'orphaned';
      `,
      [userId, ...ids],
    );
    return result.rowCount ?? 0;
  }

  async markReachable(ids: string[], userId: string): Promise<number> {
    if (ids.length === 0) return 0;

    const placeholders = ids.map((_, i) => `$${i + 2}`).join(', ');

    const result = await this.databaseService.query(
      `
        UPDATE projects.provisioned_projects
        SET status = 'provisioned', updated_at = NOW()
        WHERE (
            user_id = $1
            OR EXISTS (
              SELECT 1
              FROM orgs.workspace_members AS member
              WHERE member.workspace_id = projects.provisioned_projects.workspace_id
                AND member.user_id = $1
                AND member.role IN ('admin', 'delegated_lead', 'member')
                AND member.member_status = 'active'
            )
          )
          AND id = ANY(ARRAY[${placeholders}]::uuid[])
          AND status = 'orphaned';
      `,
      [userId, ...ids],
    );
    return result.rowCount ?? 0;
  }

  async deleteByRepoFullName(
    repoFullName: string,
  ): Promise<Array<{ id: string; user_id: string }>> {
    const result = await this.databaseService.query<{
      id: string;
      user_id: string;
    }>(
      `
        DELETE FROM projects.provisioned_projects
        WHERE lower(repo_full_name) = lower($1)
        RETURNING id, user_id;
      `,
      [repoFullName],
    );
    return result.rows;
  }

  async listAllRepoFullNames(): Promise<
    Array<{ id: string; repo_full_name: string; user_id: string }>
  > {
    const result = await this.databaseService.query<{
      id: string;
      repo_full_name: string;
      user_id: string;
    }>(
      `
        SELECT id, repo_full_name, user_id
        FROM projects.provisioned_projects
        ORDER BY created_at ASC
        LIMIT 5000;
      `,
    );
    return result.rows;
  }

  private splitRepoFullName(repoFullName: string): {
    ownerLogin: string | null;
    repoName: string | null;
  } {
    const [ownerLogin, repoName] = repoFullName.split('/');
    return {
      ownerLogin: ownerLogin?.trim() || null,
      repoName: repoName?.trim() || null,
    };
  }

  private computeWorkflowHash(data: CreateProvisionedProjectInput): string {
    return createHash('sha256')
      .update(
        [
          data.repoFullName,
          data.templateId,
          data.serviceName,
          data.workflowPath,
          data.githubCommitSha ?? '',
        ].join('\n'),
      )
      .digest('hex');
  }
}
