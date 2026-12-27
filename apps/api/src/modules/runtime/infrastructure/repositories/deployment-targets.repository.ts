import { Injectable } from '@nestjs/common';

import { DatabaseService, type SqlExecutor } from '#kernel/db/database.service';
import type {
  RepositoryNameChange,
  RepositoryNameHolder,
} from '#kernel/ports/repository-name.port';
import { ProjectManageAccess } from '../project-manage-access';
import type {
  DeploymentTargetStatus,
  DeploymentStrategy,
  DeploymentTargetSummary,
  EnvOwnershipMode,
  EnvProvider,
  EnvTargetSlot,
  UpdateDeploymentTargetMetadataInput,
} from '../../core/deployments.types';

interface DeploymentTargetRow {
  id: string;
  project_id: string;
  environment_id: string | null;
  slot: EnvTargetSlot;
  ownership_mode: EnvOwnershipMode;
  provider: EnvProvider;
  provider_connection_id: string | null;
  provider_project_id: string;
  provider_project_name: string;
  repo_full_name: string;
  branch_name: string;
  root_directory: string | null;
  build_command: string | null;
  start_command: string | null;
  image_url: string | null;
  environment_map: Record<string, unknown>;
  deployment_strategy: DeploymentStrategy | null;
  provider_metadata: Record<string, unknown> | null;
  status: DeploymentTargetStatus;
}

export interface CreateDeploymentTargetInput {
  projectId: string;
  environmentId?: string | null;
  slot: EnvTargetSlot;
  ownershipMode: EnvOwnershipMode;
  provider: EnvProvider;
  providerConnectionId?: string | null;
  providerProjectId: string;
  providerProjectName: string;
  repoFullName: string;
  branchName: string;
  rootDirectory?: string | null;
  buildCommand?: string | null;
  startCommand?: string | null;
  imageUrl?: string | null | undefined;
  environmentMap?: Record<string, unknown>;
  deploymentStrategy?: DeploymentStrategy;
  providerMetadata?: Record<string, unknown>;
}

function toInsertParams(input: CreateDeploymentTargetInput): unknown[] {
  return [
    input.projectId,
    input.slot,
    input.ownershipMode,
    input.provider,
    input.providerConnectionId ?? null,
    input.providerProjectId,
    input.providerProjectName,
    input.repoFullName,
    input.branchName,
    input.rootDirectory ?? null,
    input.buildCommand ?? null,
    input.startCommand ?? null,
    input.imageUrl ?? null,
    JSON.stringify(input.environmentMap ?? {}),
    input.deploymentStrategy ?? 'provider_native',
    JSON.stringify(input.providerMetadata ?? {}),
    input.environmentId ?? null,
  ];
}

@Injectable()
export class DeploymentTargetsRepository implements RepositoryNameHolder {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly projectAccess: ProjectManageAccess,
  ) {}

  async renameRepository(
    { from, to }: RepositoryNameChange,
    db: SqlExecutor,
  ): Promise<void> {
    await db.query(
      `
        UPDATE env_provisioning.project_deployment_targets
        SET repo_full_name = $2, updated_at = NOW()
        WHERE lower(repo_full_name) = lower($1);
      `,
      [from, to],
    );
  }

  async createDeploymentTarget(
    input: CreateDeploymentTargetInput,
  ): Promise<DeploymentTargetSummary> {
    const result = await this.databaseService.query<DeploymentTargetRow>(
      `
        INSERT INTO env_provisioning.project_deployment_targets (
          project_id,
          slot,
          ownership_mode,
          provider,
          provider_connection_id,
          provider_project_id,
          provider_project_name,
          repo_full_name,
          branch_name,
          root_directory,
          build_command,
          start_command,
          image_url,
          environment_map,
          deployment_strategy,
          provider_metadata,
          environment_id
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
        RETURNING *;
      `,
      toInsertParams(input),
    );

    const row = result.rows[0];
    if (!row) {
      throw new Error(
        'env_provisioning.project_deployment_targets INSERT returned no row',
      );
    }

    return this.toSummary(row);
  }

  async listDeploymentTargets(
    projectId: string,
    environmentId?: string,
  ): Promise<DeploymentTargetSummary[]> {
    const result = await this.databaseService.query<DeploymentTargetRow>(
      `
        SELECT *
        FROM env_provisioning.project_deployment_targets
        WHERE project_id = $1
          AND ($2::uuid IS NULL OR environment_id = $2::uuid)
        ORDER BY created_at DESC;
      `,
      [projectId, environmentId ?? null],
    );

    return result.rows.map((row) => this.toSummary(row));
  }

  async findEnvironmentTarget(
    projectId: string,
    environmentId: string,
    slot: EnvTargetSlot,
  ): Promise<DeploymentTargetSummary | null> {
    const result = await this.databaseService.query<DeploymentTargetRow>(
      `
        SELECT *
        FROM env_provisioning.project_deployment_targets
        WHERE project_id = $1 AND environment_id = $2 AND slot = $3
        LIMIT 1;
      `,
      [projectId, environmentId, slot],
    );
    const row = result.rows[0];
    return row ? this.toSummary(row) : null;
  }

  async attachEnvironment(
    projectId: string,
    targetId: string,
    environmentId: string,
  ): Promise<DeploymentTargetSummary | null> {
    const result = await this.databaseService.query<DeploymentTargetRow>(
      `
        UPDATE env_provisioning.project_deployment_targets
        SET environment_id = $3, updated_at = NOW()
        WHERE project_id = $1 AND id = $2 AND environment_id IS NULL
        RETURNING *;
      `,
      [projectId, targetId, environmentId],
    );
    const row = result.rows[0];
    return row ? this.toSummary(row) : null;
  }

  async updateProviderMetadata(
    targetId: string,
    providerMetadata: Record<string, unknown>,
    status?: DeploymentTargetStatus,
  ): Promise<DeploymentTargetSummary> {
    const result = await this.databaseService.query<DeploymentTargetRow>(
      `
        UPDATE env_provisioning.project_deployment_targets
        SET provider_metadata = $2,
            status = COALESCE($3, status),
            updated_at = NOW()
        WHERE id = $1
        RETURNING *;
      `,
      [targetId, JSON.stringify(providerMetadata), status ?? null],
    );

    const row = result.rows[0];
    if (!row) {
      throw new Error(
        'env_provisioning.project_deployment_targets UPDATE returned no row',
      );
    }

    return this.toSummary(row);
  }

  async mergeProviderMetadata(
    targetId: string,
    updates: Record<string, unknown>,
  ): Promise<void> {
    await this.databaseService.query(
      `
        UPDATE env_provisioning.project_deployment_targets
        SET provider_metadata = COALESCE(provider_metadata, '{}'::jsonb) || $2::jsonb,
            updated_at = NOW()
        WHERE id = $1;
      `,
      [targetId, JSON.stringify(updates)],
    );
  }

  async updateDeploymentTargetMetadataForUser(
    projectId: string,
    targetId: string,
    userId: string,
    input: UpdateDeploymentTargetMetadataInput,
  ): Promise<DeploymentTargetSummary | null> {
    if (!(await this.projectAccess.canManage(projectId, userId))) return null;
    const result = await this.databaseService.query<DeploymentTargetRow>(
      `
        UPDATE env_provisioning.project_deployment_targets AS target
        SET slot = CASE WHEN $3 THEN $4 ELSE target.slot END,
            provider_project_name = CASE WHEN $5 THEN $6 ELSE target.provider_project_name END,
            branch_name = CASE WHEN $7 THEN $8 ELSE target.branch_name END,
            root_directory = CASE WHEN $9 THEN $10 ELSE target.root_directory END,
            build_command = CASE WHEN $11 THEN $12 ELSE target.build_command END,
            start_command = CASE WHEN $13 THEN $14 ELSE target.start_command END,
            provider_metadata = CASE
              WHEN NOT $15 THEN target.provider_metadata
              WHEN $16::text IS NULL THEN COALESCE(target.provider_metadata, '{}'::jsonb) - 'renderEnvironmentName'
              ELSE COALESCE(target.provider_metadata, '{}'::jsonb) || jsonb_build_object('renderEnvironmentName', $16::text)
            END,
            updated_at = NOW()
        WHERE target.project_id = $1
          AND target.id = $2
        RETURNING target.*;
      `,
      [
        projectId,
        targetId,
        input.slot !== undefined,
        input.slot ?? null,
        input.providerProjectName !== undefined,
        input.providerProjectName ?? null,
        input.branchName !== undefined,
        input.branchName ?? null,
        input.rootDirectory !== undefined,
        input.rootDirectory ?? null,
        input.buildCommand !== undefined,
        input.buildCommand ?? null,
        input.startCommand !== undefined,
        input.startCommand ?? null,
        input.renderEnvironmentName !== undefined,
        input.renderEnvironmentName ?? null,
      ],
    );

    const row = result.rows[0];
    return row ? this.toSummary(row) : null;
  }

  async deleteDeploymentTargetForUser(
    projectId: string,
    targetId: string,
    userId: string,
  ): Promise<boolean> {
    if (!(await this.projectAccess.canManage(projectId, userId))) return false;
    const result = await this.databaseService.query<{ id: string }>(
      `
        DELETE FROM env_provisioning.project_deployment_targets AS target
        WHERE target.project_id = $1
          AND target.id = $2
        RETURNING target.id;
      `,
      [projectId, targetId],
    );

    return (result.rowCount ?? 0) > 0;
  }

  async findDeploymentTargetForUser(
    targetId: string,
    userId: string,
  ): Promise<DeploymentTargetSummary | null> {
    const result = await this.databaseService.query<DeploymentTargetRow>(
      `
        SELECT t.*
        FROM env_provisioning.project_deployment_targets t
        WHERE t.id = $1
        LIMIT 1;
      `,
      [targetId],
    );

    const row = result.rows[0];
    if (!row || !(await this.projectAccess.canManage(row.project_id, userId))) {
      return null;
    }
    return this.toSummary(row);
  }

  private toSummary(row: DeploymentTargetRow): DeploymentTargetSummary {
    return {
      id: row.id,
      projectId: row.project_id,
      environmentId: row.environment_id ?? null,
      slot: row.slot,
      ownershipMode: row.ownership_mode,
      provider: row.provider,
      providerConnectionId: row.provider_connection_id,
      providerProjectId: row.provider_project_id,
      providerProjectName: row.provider_project_name,
      repoFullName: row.repo_full_name,
      branchName: row.branch_name,
      rootDirectory: row.root_directory,
      buildCommand: row.build_command,
      startCommand: row.start_command,
      imageUrl: row.image_url,
      environmentMap: row.environment_map ?? {},
      deploymentStrategy: row.deployment_strategy ?? 'provider_native',
      providerMetadata: row.provider_metadata ?? {},
      status: row.status,
    };
  }
}
