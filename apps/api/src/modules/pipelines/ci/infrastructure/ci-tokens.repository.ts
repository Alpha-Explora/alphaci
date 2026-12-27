import { Inject, Injectable } from '@nestjs/common';

import { DatabaseService } from '#kernel/db/database.service';
import {
  ACCESS_DIRECTORY,
  type AccessDirectoryPort,
} from '#kernel/ports/access-directory.port';
import {
  PROJECT_OWNERSHIP,
  type ProjectOwnershipLookup,
} from '#kernel/ports/project-ownership.port';
import {
  REPOSITORY_SYNC,
  type RepositorySyncPort,
} from '#kernel/ports/repository-sync.port';
import {
  USER_SUBSCRIPTION_LOOKUP,
  type UserSubscriptionLookup,
} from '#kernel/ports/user-footprint.port';

export interface ProjectCiTokenInput {
  projectId: string;
  tokenHash: string;
  tokenPrefix: string;
}

export interface CiValidationContextRow {
  project_id: string;
  user_id: string;
  repo_full_name: string;
  project_status: 'provisioning' | 'provisioned' | 'failed';
  token_status: 'active' | 'revoked';
  subscription_status: 'inactive' | 'active' | 'canceled' | null;
  is_internal: boolean | null;
}

interface ProjectTokenStatusRow {
  status: 'active' | 'revoked';
  token_prefix: string;
  created_at: string;
  updated_at: string;
  revoked_at: string | null;
}

export interface ProjectTokenStatus {
  status: 'active' | 'revoked';
  tokenPrefix: string;
  createdAt: string;
  updatedAt: string;
  revokedAt: string | null;
}

@Injectable()
export class CiTokensRepository {
  constructor(
    private readonly databaseService: DatabaseService,
    @Inject(PROJECT_OWNERSHIP)
    private readonly projectOwnership: ProjectOwnershipLookup,
    @Inject(ACCESS_DIRECTORY)
    private readonly accessDirectory: AccessDirectoryPort,
    @Inject(USER_SUBSCRIPTION_LOOKUP)
    private readonly subscriptions: UserSubscriptionLookup,
    @Inject(REPOSITORY_SYNC)
    private readonly repositorySync: Pick<RepositorySyncPort, 'confirmName'>,
  ) {}

  async upsertProjectToken(data: ProjectCiTokenInput): Promise<void> {
    await this.databaseService.query(
      `
        INSERT INTO ci.project_ci_tokens (
          project_id,
          token_hash,
          token_prefix,
          status
        )
        VALUES ($1, $2, $3, 'active')
        ON CONFLICT (project_id)
        DO UPDATE SET
          token_hash = EXCLUDED.token_hash,
          token_prefix = EXCLUDED.token_prefix,
          status = 'active',
          revoked_at = NULL,
          updated_at = NOW();
      `,
      [data.projectId, data.tokenHash, data.tokenPrefix],
    );
  }

  async findValidationContext(
    tokenHash: string,
    repoFullName: string,
  ): Promise<CiValidationContextRow | null> {
    const tokens = await this.databaseService.query<{
      project_id: string;
      token_status: CiValidationContextRow['token_status'];
    }>(
      `
        SELECT project_id, status AS token_status
        FROM ci.project_ci_tokens
        WHERE token_hash = $1;
      `,
      [tokenHash],
    );
    for (const token of tokens.rows) {
      const project = await this.projectOwnership.findOwnership(
        token.project_id,
      );
      if (!project) continue;
      const known =
        project.repoFullName === repoFullName ||
        (await this.repositorySync.confirmName(
          project.projectId,
          repoFullName,
        ));
      if (!known) continue;
      const [[owner], subscription] = await Promise.all([
        this.accessDirectory.findUsers([project.ownerId]),
        this.subscriptions.findLatestSubscription(project.ownerId),
      ]);
      return {
        project_id: project.projectId,
        user_id: project.ownerId,
        repo_full_name: repoFullName,
        project_status:
          project.status as CiValidationContextRow['project_status'],
        token_status: token.token_status,
        subscription_status: (subscription?.status ??
          null) as CiValidationContextRow['subscription_status'],
        is_internal: owner?.internal ?? null,
      };
    }
    return null;
  }

  async hasActiveToken(tokenHash: string): Promise<boolean> {
    const result = await this.databaseService.query(
      `
        SELECT 1
        FROM ci.project_ci_tokens
        WHERE token_hash = $1
          AND status = 'active'
        LIMIT 1;
      `,
      [tokenHash],
    );
    return result.rows.length > 0;
  }

  async revokeProjectTokens(projectId: string): Promise<void> {
    await this.databaseService.query(
      `
        UPDATE ci.project_ci_tokens
        SET
          status = 'revoked',
          revoked_at = NOW(),
          updated_at = NOW()
        WHERE project_id = $1
          AND status = 'active';
      `,
      [projectId],
    );
  }

  async findProjectTokenStatus(
    projectId: string,
  ): Promise<ProjectTokenStatus | null> {
    const result = await this.databaseService.query<ProjectTokenStatusRow>(
      `
        SELECT
          status,
          token_prefix,
          created_at,
          updated_at,
          revoked_at
        FROM ci.project_ci_tokens
        WHERE project_id = $1
        LIMIT 1;
      `,
      [projectId],
    );

    const row = result.rows[0];
    if (!row) {
      return null;
    }

    return {
      status: row.status,
      tokenPrefix: row.token_prefix,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      revokedAt: row.revoked_at,
    };
  }
}
