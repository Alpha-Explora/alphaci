import type {
  GithubOrganization,
  GithubOrganizationAccess,
} from '@alphaci/api-contracts';
import { Injectable } from '@nestjs/common';

import { DatabaseService } from '#kernel/db/database.service';
import type { ApprovedGithubOrganizationsPort } from '#kernel/ports/approved-github-organizations.port';

export interface StoredGithubOrganization extends GithubOrganization {
  githubId: string | null;
}

export interface OrganizationAccessRecord {
  githubId: number | null;
  login: string;
  installationId: number | null;
  access: GithubOrganizationAccess;
}

interface GithubOrganizationRow {
  id: string;
  github_id: string | null;
  login: string;
  access: GithubOrganizationAccess;
  is_main: boolean;
  added_at: string | Date;
  checked_at: string | Date | null;
}

const UNDEFINED_TABLE = '42P01';

const COLUMNS = 'id, github_id, login, access, is_main, added_at, checked_at';

function toOrganization(row: GithubOrganizationRow): StoredGithubOrganization {
  return {
    id: row.id,
    githubId: row.github_id,
    login: row.login,
    isMain: row.is_main,
    access: row.access,
    checkedAt: row.checked_at ? new Date(row.checked_at).toISOString() : null,
    addedAt: new Date(row.added_at).toISOString(),
  };
}

@Injectable()
export class GithubOrganizationsRepository implements ApprovedGithubOrganizationsPort {
  constructor(private readonly database: DatabaseService) {}

  async findApprovedId(login: string): Promise<string | null> {
    try {
      const { rows } = await this.database.query<{ github_id: string | null }>(
        `SELECT github_id FROM orgs.github_organizations WHERE LOWER(login) = LOWER($1);`,
        [login],
      );
      return rows[0]?.github_id ?? null;
    } catch (error) {
      if ((error as { code?: unknown }).code === UNDEFINED_TABLE) return null;
      throw error;
    }
  }

  async list(): Promise<StoredGithubOrganization[]> {
    const { rows } = await this.database.query<GithubOrganizationRow>(
      `SELECT ${COLUMNS} FROM orgs.github_organizations
       ORDER BY is_main DESC, LOWER(login);`,
    );
    return rows.map(toOrganization);
  }

  async find(id: string): Promise<StoredGithubOrganization | null> {
    const { rows } = await this.database.query<GithubOrganizationRow>(
      `SELECT ${COLUMNS} FROM orgs.github_organizations WHERE id = $1;`,
      [id],
    );
    return rows[0] ? toOrganization(rows[0]) : null;
  }

  async add(
    record: OrganizationAccessRecord,
    addedBy: string,
  ): Promise<StoredGithubOrganization | null> {
    const { rows } = await this.database.query<GithubOrganizationRow>(
      `
        INSERT INTO orgs.github_organizations (
          github_id, login, installation_id, access, added_by, checked_at
        )
        VALUES ($1, $2, $3, $4, $5, NOW())
        ON CONFLICT DO NOTHING
        RETURNING ${COLUMNS};
      `,
      [
        record.githubId,
        record.login,
        record.installationId,
        record.access,
        addedBy,
      ],
    );
    return rows[0] ? toOrganization(rows[0]) : null;
  }

  async saveAccess(
    id: string,
    record: OrganizationAccessRecord,
  ): Promise<StoredGithubOrganization | null> {
    const { rows } = await this.database.query<GithubOrganizationRow>(
      `
        UPDATE orgs.github_organizations
        SET github_id = COALESCE(github_id, $2),
            login = $3,
            installation_id = $4,
            access = $5,
            checked_at = NOW()
        WHERE id = $1
        RETURNING ${COLUMNS};
      `,
      [id, record.githubId, record.login, record.installationId, record.access],
    );
    return rows[0] ? toOrganization(rows[0]) : null;
  }

  async setMain(record: OrganizationAccessRecord): Promise<void> {
    await this.database.withTransaction(async (client) => {
      await client.query(
        `SELECT pg_advisory_xact_lock(hashtext('orgs.github_organizations'));`,
      );
      await client.query(
        `DELETE FROM orgs.github_organizations
         WHERE is_main AND github_id IS NULL AND LOWER(login) <> LOWER($1);`,
        [record.login],
      );
      await client.query(
        `UPDATE orgs.github_organizations SET is_main = FALSE
         WHERE is_main AND LOWER(login) <> LOWER($1);`,
        [record.login],
      );
      const values = [
        record.githubId,
        record.login,
        record.installationId,
        record.access,
      ];
      const updated = await client.query(
        `
          UPDATE orgs.github_organizations
          SET is_main = TRUE,
              github_id = COALESCE(github_id, $1),
              login = $2,
              installation_id = COALESCE($3, installation_id),
              access = CASE WHEN $4 = 'unchecked' THEN access ELSE $4 END,
              checked_at = CASE WHEN $4 = 'unchecked' THEN checked_at ELSE NOW() END
          WHERE id = (
            SELECT id FROM orgs.github_organizations
            WHERE github_id = $1 OR LOWER(login) = LOWER($2)
            ORDER BY (github_id = $1) DESC NULLS LAST
            LIMIT 1
          );
        `,
        values,
      );
      if (updated.rowCount) return;
      await client.query(
        `
          INSERT INTO orgs.github_organizations (
            github_id, login, installation_id, access, is_main, checked_at
          )
          VALUES ($1, $2, $3, $4, TRUE, CASE WHEN $4 = 'unchecked' THEN NULL ELSE NOW() END);
        `,
        values,
      );
    });
  }

  async remove(id: string): Promise<boolean> {
    const { rowCount } = await this.database.query(
      `DELETE FROM orgs.github_organizations WHERE id = $1 AND NOT is_main;`,
      [id],
    );
    return (rowCount ?? 0) > 0;
  }
}
