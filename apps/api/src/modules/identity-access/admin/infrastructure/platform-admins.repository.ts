import type {
  AppRole,
  AppRoleSource,
  PlatformRole,
} from '@alphaci/api-contracts';
import { Injectable } from '@nestjs/common';

import { DatabaseService } from '#kernel/db/database.service';
import {
  parseSpecialAccess,
  type SpecialAccess,
} from '#kernel/rules/special-access.rules';

export type {
  AppRole,
  AppRoleSource,
  PlatformRole,
} from '@alphaci/api-contracts';

export interface PlatformAdminRecord {
  userId: string;
  login: string;
  displayName: string | null;
  role: PlatformRole;
  grantedBy: string | null;
  grantedAt: string;
}

interface PlatformAdminRow {
  user_id: string;
  login: string;
  display_name: string | null;
  role: PlatformRole;
  granted_by: string | null;
  granted_at: string;
}

@Injectable()
export class PlatformAdminsRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async findRole(userId: string): Promise<PlatformRole | null> {
    const result = await this.databaseService.query<{ role: PlatformRole }>(
      `SELECT role FROM identity.platform_admins WHERE user_id = $1 LIMIT 1;`,
      [userId],
    );
    return result.rows[0]?.role ?? null;
  }

  async findAppRole(userId: string): Promise<AppRole> {
    const result = await this.databaseService.query<{ app_role: AppRole }>(
      `SELECT app_role FROM identity.app_users WHERE id = $1 LIMIT 1;`,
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

  async setSpecialAccess(
    userId: string,
    access: readonly SpecialAccess[],
  ): Promise<void> {
    await this.databaseService.query(
      `UPDATE identity.app_users SET special_access = $2::text[] WHERE id = $1;`,
      [userId, parseSpecialAccess(access)],
    );
  }

  async setAppRole(
    userId: string,
    role: AppRole,
    source: AppRoleSource = 'manual',
  ): Promise<void> {
    await this.databaseService.query(
      `UPDATE identity.app_users SET app_role = $2, app_role_source = $3 WHERE id = $1;`,
      [userId, role, source],
    );
  }

  async findAppRoleWithSource(
    userId: string,
  ): Promise<{ role: AppRole; source: AppRoleSource }> {
    const result = await this.databaseService.query<{
      app_role: AppRole;
      app_role_source: AppRoleSource;
    }>(
      `SELECT app_role, app_role_source FROM identity.app_users WHERE id = $1 LIMIT 1;`,
      [userId],
    );
    const row = result.rows[0];
    return {
      role: row?.app_role ?? 'member',
      source: row?.app_role_source ?? 'github_team',
    };
  }

  async setAppRoleSource(userId: string, source: AppRoleSource): Promise<void> {
    await this.databaseService.query(
      `UPDATE identity.app_users SET app_role_source = $2 WHERE id = $1;`,
      [userId, source],
    );
  }

  async listGithubTeamSyncedUsers(): Promise<
    Array<{ id: string; login: string; appRole: AppRole }>
  > {
    const result = await this.databaseService.query<{
      id: string;
      login: string;
      app_role: AppRole;
    }>(
      `
        SELECT id, login, app_role
        FROM identity.app_users
        WHERE app_role_source = 'github_team'
          AND archived_at IS NULL
          AND login IS NOT NULL;
      `,
    );
    return result.rows.map((row) => ({
      id: row.id,
      login: row.login,
      appRole: row.app_role,
    }));
  }

  async findUserIdByGithubLogin(login: string): Promise<string | null> {
    const result = await this.databaseService.query<{ id: string }>(
      `SELECT id FROM identity.app_users WHERE LOWER(login) = LOWER($1) LIMIT 1;`,
      [login],
    );
    return result.rows[0]?.id ?? null;
  }

  async list(): Promise<PlatformAdminRecord[]> {
    const result = await this.databaseService.query<PlatformAdminRow>(
      `
        SELECT pa.user_id, u.login, u.display_name, pa.role, pa.granted_by, pa.granted_at
        FROM identity.platform_admins AS pa
        JOIN identity.app_users AS u ON u.id = pa.user_id
        ORDER BY pa.granted_at ASC;
      `,
    );
    return result.rows.map((row) => this.toRecord(row));
  }

  async grant(
    userId: string,
    role: PlatformRole,
    grantedBy: string,
  ): Promise<void> {
    await this.databaseService.query(
      `
        INSERT INTO identity.platform_admins (user_id, role, granted_by)
        VALUES ($1, $2, $3)
        ON CONFLICT (user_id)
        DO UPDATE SET role = EXCLUDED.role, granted_by = EXCLUDED.granted_by, granted_at = NOW();
      `,
      [userId, role, grantedBy],
    );
  }

  async revoke(userId: string): Promise<void> {
    await this.databaseService.query(
      `DELETE FROM identity.platform_admins WHERE user_id = $1;`,
      [userId],
    );
  }

  async countSuperAdmins(): Promise<number> {
    const result = await this.databaseService.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM identity.platform_admins WHERE role = 'super_admin';`,
    );
    return Number(result.rows[0]?.count ?? '0');
  }

  private toRecord(row: PlatformAdminRow): PlatformAdminRecord {
    return {
      userId: row.user_id,
      login: row.login,
      displayName: row.display_name,
      role: row.role,
      grantedBy: row.granted_by,
      grantedAt: row.granted_at,
    };
  }
}
