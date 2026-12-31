import { createHash } from 'node:crypto';

import { Inject, Injectable, Logger } from '@nestjs/common';

import { DatabaseService, type SqlExecutor } from '#kernel/db/database.service';
import {
  ACCESS_DIRECTORY,
  workspaceIdsWithRole,
  type AccessDirectoryPort,
  type AccessScope,
} from '#kernel/ports/access-directory.port';
import type { PlatformAppRole } from '#kernel/ports/platform-admin.port';
import type { ProjectOwnership } from '#kernel/ports/project-ownership.port';
import type {
  RepositoryNameChange,
  RepositoryNameHolder,
} from '#kernel/ports/repository-name.port';
import type { SpecialAccess } from '#kernel/rules/special-access.rules';
import type { ProjectVisibilityLookup } from '#kernel/ports/project-visibility.port';
import { MOBILE_TEMPLATES } from '../domain/mobile-builds.rules';
import type {
  ProjectEnvironmentInput,
  ProjectEnvironmentRecord,
} from '../domain/project-environment.policy';

const MANAGING_WORKSPACE_ROLES = ['admin', 'delegated_lead', 'member'] as const;

function projectVisibilitySql(first: number): string {
  return `(
    $${first}::boolean
    OR pp.user_id = $${first + 1}
    OR pp.workspace_id = ANY($${first + 2}::uuid[])
    OR pp.id = ANY($${first + 3}::uuid[])
  )`;
}

function visibilityParams(scope: AccessScope): unknown[] {
  return [
    scope.platformAdmin,
    scope.userId,
    workspaceIdsWithRole(scope),
    [...scope.assignedProjectIds],
  ];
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
  implements ProjectVisibilityLookup, RepositoryNameHolder
{
  private readonly logger = new Logger(ProjectsRepository.name);

  constructor(
    private readonly databaseService: DatabaseService,
    @Inject(ACCESS_DIRECTORY)
    private readonly accessDirectory: AccessDirectoryPort,
  ) {}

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

    const scope = await this.accessDirectory.resolveAccessScope(userId);
    const workspaceFilter = workspaceId ? 'AND pp.workspace_id = $7' : '';
    const values = [
      userId,
      safeLimit,
      ...visibilityParams(scope),
      ...(workspaceId ? [workspaceId] : []),
    ];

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
        WHERE ${projectVisibilitySql(3)}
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
    const scope = await this.accessDirectory.resolveAccessScope(userId);
    return (
      scope.platformAdmin || workspaceIdsWithRole(scope).includes(workspaceId)
    );
  }

  listAdminGithubLogins(): Promise<string[]> {
    return this.accessDirectory.listAdminGithubLogins();
  }

  findAppRole(userId: string): Promise<PlatformAppRole> {
    return this.accessDirectory.findEffectiveAppRole(userId);
  }

  findSpecialAccess(userId: string): Promise<SpecialAccess[]> {
    return this.accessDirectory.findSpecialAccess(userId);
  }

  async listWorkspaceLeadIds(workspaceId: string): Promise<string[]> {
    const members =
      await this.accessDirectory.listActiveWorkspaceMembers(workspaceId);
    return members
      .filter((member) => member.appRole === 'lead')
      .map((member) => member.id);
  }

  async listWorkspaceLeadAndDeveloperIds(
    workspaceId: string,
  ): Promise<string[]> {
    const members =
      await this.accessDirectory.listActiveWorkspaceMembers(workspaceId);
    return members
      .filter(
        (member) => member.appRole === 'lead' || member.appRole === 'member',
      )
      .map((member) => member.id);
  }

  async listWorkspaceMembers(workspaceId: string): Promise<
    Array<{
      id: string;
      login: string | null;
      name: string | null;
      role: PlatformAppRole;
    }>
  > {
    const members =
      await this.accessDirectory.listActiveWorkspaceMembers(workspaceId);
    return members
      .filter((member) => !member.archived)
      .map((member) => ({
        id: member.id,
        login: member.login,
        name: member.name,
        role: member.effectiveRole,
      }));
  }

  async findPeople(
    userIds: readonly string[],
  ): Promise<Array<{ id: string; login: string | null; name: string | null }>> {
    const users = await this.accessDirectory.findUsers(userIds);
    return users.map(({ id, login, name }) => ({ id, login, name }));
  }

  async findOwnership(projectId: string): Promise<ProjectOwnership | null> {
    const result = await this.databaseService.query<{
      id: string;
      user_id: string;
      workspace_id: string | null;
      repo_full_name: string | null;
      status: string;
    }>(
      `SELECT id, user_id, workspace_id, repo_full_name, status FROM projects.provisioned_projects WHERE id = $1 LIMIT 1;`,
      [projectId],
    );
    const row = result.rows[0];
    return row
      ? {
          projectId: row.id,
          ownerId: row.user_id,
          workspaceId: row.workspace_id,
          repoFullName: row.repo_full_name,
          status: row.status,
        }
      : null;
  }

  async findProjectsWithEnvironments(
    projectIds: readonly string[],
  ): Promise<Set<string>> {
    const wanted = [...new Set(projectIds)];
    if (wanted.length === 0) return new Set();
    const result = await this.databaseService.query<{ project_id: string }>(
      `
        SELECT DISTINCT project_id
        FROM projects.project_environments
        WHERE project_id = ANY($1::uuid[]);
      `,
      [wanted],
    );
    return new Set(result.rows.map((row) => row.project_id));
  }

  async listMobileCandidates(
    projectIds: readonly string[],
  ): Promise<Array<{ id: string; template_id: string | null }>> {
    if (projectIds.length === 0) return [];
    const result = await this.databaseService.query<{
      id: string;
      template_id: string | null;
    }>(
      `
        SELECT id, template_id
        FROM projects.provisioned_projects
        WHERE id = ANY($1::uuid[])
          AND (status = 'connected' OR template_id = ANY($2::text[]));
      `,
      [projectIds, Object.values(MOBILE_TEMPLATES)],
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
    const [user] = await this.accessDirectory.findUsers([userId]);
    return user?.login ?? null;
  }

  async findUserIdByLogin(login: string): Promise<string | null> {
    const found = await this.accessDirectory.findUserIdsByLogin([login]);
    return found.get(login.toLowerCase()) ?? null;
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
    const scope = await this.accessDirectory.resolveAccessScope(userId);
    const result = await this.databaseService.query<WorkspaceProjectSummaryRow>(
      `
        SELECT pp.id, pp.repo_full_name, pp.service_name, pp.repo_name,
               pp.repo_shape, pp.project_type_id, pp.status
        FROM projects.provisioned_projects AS pp
        WHERE pp.id = ANY($1::uuid[])
          AND ${projectVisibilitySql(2)};
      `,
      [ids, ...visibilityParams(scope)],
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
          AND ${projectVisibilitySql(2)}
        LIMIT 1;
      `,
      [id, ...(await this.accessParams(userId, allowedRoles))],
    );

    return result.rows[0] ?? null;
  }

  async listVisibleReportProjects(
    userId: string,
    workspaceId?: string,
    repoFullName?: string,
  ): Promise<string[]> {
    const scope = await this.accessDirectory.resolveAccessScope(userId);
    const result = await this.databaseService.query<{ id: string }>(
      `
        SELECT pp.id
        FROM projects.provisioned_projects AS pp
        WHERE pp.status = 'provisioned'
          AND pp.repo_full_name IS NOT NULL
          AND ($1::uuid IS NULL OR pp.workspace_id = $1::uuid)
          AND ($2::text IS NULL OR lower(pp.repo_full_name) = lower($2))
          AND ${projectVisibilitySql(3)};
      `,
      [workspaceId ?? null, repoFullName ?? null, ...visibilityParams(scope)],
    );
    return result.rows.map((r) => r.id);
  }

  async listVisibleProvisioned(
    userId: string,
  ): Promise<
    Array<{ id: string; repo_full_name: string; workspace_id: string | null }>
  > {
    const scope = await this.accessDirectory.resolveAccessScope(userId);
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
          AND ${projectVisibilitySql(1)}
        ORDER BY lower(pp.repo_full_name), pp.created_at;
      `,
      visibilityParams(scope),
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

  async markMobilePipeline(
    id: string,
    input: {
      templateId: string;
      projectTypeId: string;
      workflowPath: string;
      commitSha: string;
    },
  ): Promise<void> {
    await this.databaseService.query(
      `
        UPDATE projects.provisioned_projects
        SET
          status            = 'provisioned',
          template_id       = $2,
          project_type_id   = $3,
          workflow_path     = $4,
          github_commit_sha = $5,
          updated_at        = NOW()
        WHERE id = $1;
      `,
      [
        id,
        input.templateId,
        input.projectTypeId,
        input.workflowPath,
        input.commitSha,
      ],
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
          AND ${projectVisibilitySql(2)}
        RETURNING id;
      `,
      [id, ...(await this.accessParams(userId, allowedRoles))],
    );
    return (result.rowCount ?? 0) > 0;
  }

  async markOrphaned(ids: string[], userId: string): Promise<number> {
    if (ids.length === 0) return 0;

    const scope = await this.accessDirectory.resolveAccessScope(userId);
    const result = await this.databaseService.query(
      `
        UPDATE projects.provisioned_projects
        SET status = 'orphaned', updated_at = NOW()
        WHERE (user_id = $1 OR workspace_id = ANY($2::uuid[]))
          AND id = ANY($3::uuid[])
          AND status <> 'orphaned';
      `,
      [userId, workspaceIdsWithRole(scope, MANAGING_WORKSPACE_ROLES), ids],
    );
    return result.rowCount ?? 0;
  }

  async markReachable(ids: string[], userId: string): Promise<number> {
    if (ids.length === 0) return 0;

    const scope = await this.accessDirectory.resolveAccessScope(userId);
    const result = await this.databaseService.query(
      `
        UPDATE projects.provisioned_projects
        SET status = CASE WHEN workflow_path = '' THEN 'connected' ELSE 'provisioned' END,
            updated_at = NOW()
        WHERE (user_id = $1 OR workspace_id = ANY($2::uuid[]))
          AND id = ANY($3::uuid[])
          AND status = 'orphaned';
      `,
      [userId, workspaceIdsWithRole(scope, MANAGING_WORKSPACE_ROLES), ids],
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

  async renameRepository(
    { from, to }: RepositoryNameChange,
    db: SqlExecutor,
  ): Promise<void> {
    await db.query(
      `
        UPDATE projects.qa_run_repositories
        SET repo_full_name = $2
        WHERE lower(repo_full_name) = lower($1);
      `,
      [from, to],
    );
    await db.query(
      `
        UPDATE projects.provisioned_projects
        SET repo_full_name = $2,
            repo_name = split_part($2, '/', 2),
            github_repository_url = 'https://github.com/' || $2,
            updated_at = NOW()
        WHERE lower(repo_full_name) = lower($1);
      `,
      [from, to],
    );
  }

  async findTrackedRepoFullNames(
    repoFullNames: readonly string[],
  ): Promise<ReadonlySet<string>> {
    if (repoFullNames.length === 0) return new Set();
    const result = await this.databaseService.query<{ name: string }>(
      `
        SELECT DISTINCT lower(repo_full_name) AS name
        FROM projects.provisioned_projects
        WHERE lower(repo_full_name) = ANY($1::text[]);
      `,
      [repoFullNames.map((name) => name.toLowerCase())],
    );
    return new Set(result.rows.map((row) => row.name));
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

  private async accessParams(
    userId: string,
    allowedRoles: readonly string[] | undefined,
  ): Promise<unknown[]> {
    const scope = await this.accessDirectory.resolveAccessScope(userId);
    if (!allowedRoles) return visibilityParams(scope);
    return [
      false,
      userId,
      scope.memberships
        .filter((grant) => allowedRoles.includes(grant.role))
        .map((grant) => grant.workspaceId),
      [],
    ];
  }
}
