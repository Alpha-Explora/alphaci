import { Injectable } from '@nestjs/common';

import { DatabaseService } from '#kernel/db/database.service';
import type { AppRole, AppRoleSource } from './platform-admins.repository';

export interface AdminUserRow {
  id: string;
  login: string;
  display_name: string | null;
  email: string | null;
  avatar_url: string | null;
  provider: string;
  created_at: string;
  last_login_at: string | null;
  archived_at: string | null;
  onboarding_completed_at: string | null;
  app_role: AppRole;
  app_role_source: AppRoleSource;
  special_access: string[] | null;
}

export interface ListUsersOptions {
  search?: string;
  limit: number;
  offset: number;
}

const ADMIN_USER_COLUMNS = `
  u.id, u.login, u.display_name, u.email, u.avatar_url, u.provider,
  u.created_at, u.last_login_at, u.archived_at, u.onboarding_completed_at,
  u.app_role,
  u.app_role_source,
  u.special_access`;

@Injectable()
export class AdminRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async countUsers(search?: string): Promise<number> {
    const { clause, params } = this.buildSearchClause(search, 1);
    const result = await this.databaseService.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM identity.app_users AS u ${clause};`,
      params,
    );
    return Number(result.rows[0]?.count ?? '0');
  }

  async listUsers(options: ListUsersOptions): Promise<AdminUserRow[]> {
    const { clause, params } = this.buildSearchClause(options.search, 1);
    const limitParam = `$${params.length + 1}`;
    const offsetParam = `$${params.length + 2}`;

    const result = await this.databaseService.query<AdminUserRow>(
      `
        SELECT ${ADMIN_USER_COLUMNS}
        FROM identity.app_users AS u
        ${clause}
        ORDER BY u.created_at DESC
        LIMIT ${limitParam} OFFSET ${offsetParam};
      `,
      [...params, options.limit, options.offset],
    );
    return result.rows;
  }

  async findUserById(userId: string): Promise<AdminUserRow | null> {
    const result = await this.databaseService.query<AdminUserRow>(
      `
        SELECT ${ADMIN_USER_COLUMNS}
        FROM identity.app_users AS u
        WHERE u.id = $1
        LIMIT 1;
      `,
      [userId],
    );
    return result.rows[0] ?? null;
  }

  private buildSearchClause(
    search: string | undefined,
    startIndex: number,
  ): { clause: string; params: unknown[] } {
    const trimmed = search?.trim();
    if (!trimmed) {
      return { clause: '', params: [] };
    }
    const p = `$${startIndex}`;
    return {
      clause: `WHERE (u.login ILIKE ${p} OR u.display_name ILIKE ${p} OR u.email ILIKE ${p})`,
      params: [`%${trimmed}%`],
    };
  }
}
