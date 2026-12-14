import { Injectable } from '@nestjs/common';

import { DatabaseService } from '#kernel/db/database.service';
import type {
  UserProjectFootprintPort,
  UserProjectRow,
  UserWorkflowRow,
} from '#kernel/ports/user-footprint.port';

@Injectable()
export class UserProjectFootprintRepository implements UserProjectFootprintPort {
  constructor(private readonly databaseService: DatabaseService) {}

  async countOwnedProjects(
    userIds: readonly string[],
  ): Promise<Map<string, number>> {
    if (userIds.length === 0) return new Map();
    const result = await this.databaseService.query<{
      user_id: string;
      count: number;
    }>(
      `
        SELECT user_id, COUNT(*)::int AS count
          FROM projects.provisioned_projects
         WHERE user_id = ANY($1::uuid[])
           AND is_example = false
         GROUP BY user_id;
      `,
      [[...new Set(userIds)]],
    );
    return new Map(result.rows.map((row) => [row.user_id, row.count]));
  }

  async listOwnedProjectIds(userId: string): Promise<string[]> {
    const result = await this.databaseService.query<{ id: string }>(
      `SELECT id FROM projects.provisioned_projects WHERE user_id = $1;`,
      [userId],
    );
    return result.rows.map((row) => row.id);
  }

  async countWorkflowUpdateRequests(
    projectIds: readonly string[],
  ): Promise<number> {
    if (projectIds.length === 0) return 0;
    const result = await this.databaseService.query<{ count: number }>(
      `
        SELECT COUNT(*)::int AS count
          FROM projects.project_workflow_update_requests
         WHERE project_id = ANY($1::uuid[]);
      `,
      [[...projectIds]],
    );
    return result.rows[0]?.count ?? 0;
  }

  async listOwnedProjects(
    userId: string,
    limit: number,
  ): Promise<UserProjectRow[]> {
    const result = await this.databaseService.query<UserProjectRow>(
      `
        SELECT id, repo_full_name, service_name, status, is_example, created_at
          FROM projects.provisioned_projects
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT $2;
      `,
      [userId, limit],
    );
    return result.rows;
  }

  async listGeneratedWorkflows(
    userId: string,
    limit: number,
  ): Promise<UserWorkflowRow[]> {
    const result = await this.databaseService.query<UserWorkflowRow>(
      `
        SELECT id, template_name, stack, service_name, created_at
          FROM workflow.workflow_generations
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT $2;
      `,
      [userId, limit],
    );
    return result.rows;
  }
}
