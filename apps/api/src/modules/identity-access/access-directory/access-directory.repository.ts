import { Injectable } from '@nestjs/common';

import { DatabaseService } from '#kernel/db/database.service';
import type {
  AccessScope,
  DirectoryUser,
  ProjectPlacement,
  WorkspaceMembershipGrant,
} from '#kernel/ports/access-directory.port';
import type { PlatformAppRole } from '#kernel/ports/platform-admin.port';
import {
  parseSpecialAccess,
  type SpecialAccess,
} from '#kernel/rules/special-access.rules';

interface DirectoryUserRow {
  id: string;
  login: string | null;
  display_name: string | null;
  avatar_url: string | null;
  app_role: PlatformAppRole | null;
  platform_admin: boolean;
  archived: boolean;
  internal: boolean | null;
}

const DIRECTORY_USER_COLUMNS = `
  u.id,
  u.login,
  u.display_name,
  u.avatar_url,
  u.app_role,
  EXISTS (SELECT 1 FROM identity.platform_admins pa WHERE pa.user_id = u.id) AS platform_admin,
  (u.archived_at IS NOT NULL) AS archived,
  u.is_internal AS internal`;

function toDirectoryUser(row: DirectoryUserRow): DirectoryUser {
  const appRole = row.app_role ?? 'member';
  return {
    id: row.id,
    login: row.login,
    name: row.display_name,
    avatarUrl: row.avatar_url,
    appRole,
    effectiveRole: row.platform_admin ? 'admin' : appRole,
    archived: row.archived,
    internal: row.internal === true,
  };
}

@Injectable()
export class AccessDirectoryRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async resolveAccessScope(userId: string): Promise<AccessScope> {
    const [admin, memberships, assignments] = await Promise.all([
      this.databaseService.query<{ platform_admin: boolean }>(
        `
          SELECT (
            EXISTS (SELECT 1 FROM identity.app_users u
                     WHERE u.id = $1 AND u.app_role = 'admin')
            OR EXISTS (SELECT 1 FROM identity.platform_admins pa
                        WHERE pa.user_id = $1)
          ) AS platform_admin;
        `,
        [userId],
      ),
      this.databaseService.query<{
        workspace_id: string;
        role: WorkspaceMembershipGrant['role'];
      }>(
        `
          SELECT m.workspace_id, m.role
            FROM orgs.workspace_members m
           WHERE m.user_id = $1
             AND m.member_status = 'active';
        `,
        [userId],
      ),
      this.databaseService.query<{ provisioned_project_id: string }>(
        `
          SELECT DISTINCT r.provisioned_project_id
            FROM hierarchy.repositories r
            JOIN hierarchy.repository_assignments a ON a.repository_id = r.id
           WHERE a.user_id = $1
             AND a.status IN ('active', 'pending')
             AND r.provisioned_project_id IS NOT NULL;
        `,
        [userId],
      ),
    ]);
    return {
      userId,
      platformAdmin: admin.rows[0]?.platform_admin ?? false,
      memberships: memberships.rows.map((row) => ({
        workspaceId: row.workspace_id,
        role: row.role,
      })),
      assignedProjectIds: assignments.rows.map(
        (row) => row.provisioned_project_id,
      ),
    };
  }

  async findEffectiveAppRole(userId: string): Promise<PlatformAppRole> {
    const [user] = await this.findUsers([userId]);
    return user?.effectiveRole ?? 'member';
  }

  async findSpecialAccess(userId: string): Promise<SpecialAccess[]> {
    const result = await this.databaseService.query<{
      special_access: string[] | null;
    }>(`SELECT special_access FROM identity.app_users WHERE id = $1 LIMIT 1;`, [
      userId,
    ]);
    return parseSpecialAccess(result.rows[0]?.special_access ?? []);
  }

  async findUsers(userIds: readonly string[]): Promise<DirectoryUser[]> {
    if (userIds.length === 0) return [];
    const result = await this.databaseService.query<DirectoryUserRow>(
      `
        SELECT ${DIRECTORY_USER_COLUMNS}
          FROM identity.app_users u
         WHERE u.id = ANY($1::uuid[]);
      `,
      [[...new Set(userIds)]],
    );
    return result.rows.map(toDirectoryUser);
  }

  async findUserIdsByLogin(
    logins: readonly string[],
  ): Promise<Map<string, string>> {
    const wanted = [...new Set(logins.map((login) => login.toLowerCase()))];
    if (wanted.length === 0) return new Map();
    const result = await this.databaseService.query<{
      login: string;
      id: string;
    }>(
      `
        SELECT DISTINCT ON (lower(u.login)) lower(u.login) AS login, u.id
          FROM identity.app_users u
         WHERE lower(u.login) = ANY($1::text[]);
      `,
      [wanted],
    );
    return new Map(result.rows.map((row) => [row.login, row.id]));
  }

  async listActiveWorkspaceMembers(
    workspaceId: string,
  ): Promise<DirectoryUser[]> {
    const result = await this.databaseService.query<DirectoryUserRow>(
      `
        SELECT DISTINCT ${DIRECTORY_USER_COLUMNS}
          FROM orgs.workspace_members m
          JOIN identity.app_users u ON u.id = m.user_id
         WHERE m.workspace_id = $1
           AND m.member_status = 'active'
         ORDER BY u.login;
      `,
      [workspaceId],
    );
    return result.rows.map(toDirectoryUser);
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

  async findProjectPlacements(
    projectIds: readonly string[],
  ): Promise<Map<string, ProjectPlacement>> {
    const wanted = [...new Set(projectIds)];
    if (wanted.length === 0) return new Map();
    const result = await this.databaseService.query<{
      project_id: string;
      delivery_project_id: string | null;
      group_id: string | null;
    }>(
      `
        SELECT DISTINCT ON (r.provisioned_project_id)
               r.provisioned_project_id AS project_id,
               r.delivery_project_id,
               r.group_id
          FROM hierarchy.repositories r
         WHERE r.provisioned_project_id = ANY($1::uuid[]);
      `,
      [wanted],
    );
    return new Map(
      result.rows.map((row) => [
        row.project_id,
        { deliveryProjectId: row.delivery_project_id, groupId: row.group_id },
      ]),
    );
  }
}
