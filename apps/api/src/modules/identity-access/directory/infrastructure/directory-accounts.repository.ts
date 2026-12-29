import { Injectable } from '@nestjs/common';

import { DatabaseService } from '#kernel/db/database.service';

export interface DirectoryAccount {
  id: string;
  login: string;
  name: string | null;
  email: string | null;
  avatarUrl: string | null;
  isActiveMember: boolean;
}

@Injectable()
export class DirectoryAccountsRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async findByLogins(
    logins: string[],
    workspaceId: string | null,
  ): Promise<DirectoryAccount[]> {
    if (logins.length === 0) return [];
    const result = await this.databaseService.query<{
      id: string;
      login: string;
      display_name: string | null;
      email: string | null;
      avatar_url: string | null;
      is_active_member: boolean;
    }>(
      `
        SELECT
          app_user.id, app_user.login, app_user.display_name,
          app_user.email, app_user.avatar_url,
          EXISTS (
            SELECT 1 FROM orgs.workspace_members AS member
            WHERE member.workspace_id = $2
              AND member.user_id = app_user.id
              AND member.member_status = 'active'
          ) AS is_active_member
        FROM identity.app_users AS app_user
        WHERE lower(app_user.login) = ANY($1::text[])
          AND app_user.archived_at IS NULL;
      `,
      [logins.map((login) => login.toLowerCase()), workspaceId],
    );
    return result.rows.map((row) => ({
      id: row.id,
      login: row.login,
      name: row.display_name,
      email: row.email,
      avatarUrl: row.avatar_url,
      isActiveMember: row.is_active_member,
    }));
  }

  async findActiveById(
    userId: string,
  ): Promise<{ id: string; login: string } | null> {
    const result = await this.databaseService.query<{
      id: string;
      login: string;
    }>(
      `
        SELECT id, login
        FROM identity.app_users
        WHERE id = $1 AND archived_at IS NULL AND login IS NOT NULL
        LIMIT 1;
      `,
      [userId],
    );
    return result.rows[0] ?? null;
  }

  async listTeammateNames(
    userId: string,
  ): Promise<Array<{ login: string; name: string }>> {
    const result = await this.databaseService.query<{
      login: string;
      name: string;
    }>(
      `
        SELECT person.login, person.display_name AS name
        FROM identity.app_users AS person
        WHERE person.login IS NOT NULL
          AND person.display_name <> person.login
          AND (
            person.id = $1
            OR EXISTS (
              SELECT 1 FROM identity.app_users AS viewer
              WHERE viewer.id = $1 AND viewer.app_role = 'admin'
            )
            OR EXISTS (
              SELECT 1 FROM identity.platform_admins AS admin
              WHERE admin.user_id = $1
            )
            OR EXISTS (
              SELECT 1
              FROM orgs.workspace_members AS mine
              JOIN orgs.workspace_members AS theirs
                ON theirs.workspace_id = mine.workspace_id
              WHERE mine.user_id = $1
                AND mine.member_status = 'active'
                AND theirs.user_id = person.id
            )
          )
        ORDER BY person.login;
      `,
      [userId],
    );
    return result.rows;
  }

  async listActivePeople(): Promise<
    Array<{ login: string; avatarUrl: string | null }>
  > {
    const result = await this.databaseService.query<{
      login: string;
      avatar_url: string | null;
    }>(
      `
        SELECT login, avatar_url
        FROM identity.app_users
        WHERE archived_at IS NULL AND login IS NOT NULL
        ORDER BY lower(login);
      `,
    );
    return result.rows.map((row) => ({
      login: row.login,
      avatarUrl: row.avatar_url,
    }));
  }
}
