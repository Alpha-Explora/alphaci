import { Injectable } from '@nestjs/common';

import { DatabaseService, type SqlExecutor } from '#kernel/db/database.service';
import type {
  LinkedRepositoriesPort,
  LinkedRepository,
} from '#kernel/ports/linked-repositories.port';
import type { RepositoryNameChange } from '#kernel/ports/repository-name.port';

interface LinkedRepositoryRow {
  id: string;
  provisioned_project_id: string | null;
  group_id: string;
  created_by: string | null;
  name: string;
  repo_full_name: string;
  github_repo_id: string | number | null;
  status: string;
}

@Injectable()
export class LinkedRepositoriesRepository implements LinkedRepositoriesPort {
  constructor(private readonly databaseService: DatabaseService) {}

  listAll(): Promise<LinkedRepository[]> {
    return this.select('TRUE', []);
  }

  async findById(repositoryId: string): Promise<LinkedRepository | null> {
    return (await this.select('id = $1', [repositoryId]))[0] ?? null;
  }

  async findByProject(projectId: string): Promise<LinkedRepository | null> {
    const found = await this.select('provisioned_project_id = $1', [projectId]);
    return found[0] ?? null;
  }

  async findByFullName(repoFullName: string): Promise<LinkedRepository | null> {
    const found = await this.select('lower(repo_full_name) = lower($1)', [
      repoFullName,
    ]);
    return found[0] ?? null;
  }

  async saveGithubId(
    repositoryId: string,
    githubRepoId: string,
  ): Promise<void> {
    await this.databaseService.query(
      `UPDATE hierarchy.repositories SET github_repo_id = $2 WHERE id = $1;`,
      [repositoryId, githubRepoId],
    );
  }

  async setArchived(repositoryId: string, archived: boolean): Promise<void> {
    await this.databaseService.query(
      `
        UPDATE hierarchy.repositories
        SET status = CASE WHEN $2 THEN 'archived' ELSE 'active' END,
            archived_at = CASE WHEN $2 THEN NOW() ELSE NULL END,
            updated_at = NOW()
        WHERE id = $1;
      `,
      [repositoryId, archived],
    );
  }

  async renameRepository(
    { from, to }: RepositoryNameChange,
    db: SqlExecutor,
  ): Promise<void> {
    await db.query(
      `
        UPDATE hierarchy.repositories
        SET repo_full_name = $2,
            name = split_part($2, '/', 2),
            updated_at = NOW()
        WHERE lower(repo_full_name) = lower($1);
      `,
      [from, to],
    );
  }

  private async select(
    condition: string,
    values: unknown[],
  ): Promise<LinkedRepository[]> {
    const result = await this.databaseService.query<LinkedRepositoryRow>(
      `
        SELECT id, provisioned_project_id, group_id, created_by, name,
               repo_full_name, github_repo_id, status
        FROM hierarchy.repositories
        WHERE repo_full_name IS NOT NULL AND ${condition}
        ORDER BY created_at, id;
      `,
      values,
    );
    return result.rows.map((row) => ({
      repositoryId: row.id,
      projectId: row.provisioned_project_id,
      groupId: row.group_id,
      createdBy: row.created_by,
      name: row.name,
      repoFullName: row.repo_full_name,
      githubRepoId:
        row.github_repo_id === null ? null : String(row.github_repo_id),
      archived: row.status === 'archived',
    }));
  }
}
