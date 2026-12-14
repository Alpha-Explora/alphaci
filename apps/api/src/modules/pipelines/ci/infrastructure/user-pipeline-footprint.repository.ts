import { Injectable } from '@nestjs/common';

import { DatabaseService } from '#kernel/db/database.service';
import type {
  UserFailedRunRow,
  UserPipelineFootprintPort,
} from '#kernel/ports/user-footprint.port';

@Injectable()
export class UserPipelineFootprintRepository implements UserPipelineFootprintPort {
  constructor(private readonly databaseService: DatabaseService) {}

  async countFailedRuns(
    userIds: readonly string[],
  ): Promise<Map<string, number>> {
    if (userIds.length === 0) return new Map();
    const result = await this.databaseService.query<{
      user_id: string;
      count: number;
    }>(
      `
        SELECT user_id, COUNT(*)::int AS count
          FROM workflow.ci_run_reports
         WHERE user_id = ANY($1::uuid[])
           AND status = 'failure'
         GROUP BY user_id;
      `,
      [[...new Set(userIds)]],
    );
    return new Map(result.rows.map((row) => [row.user_id, row.count]));
  }

  async listFailedRuns(
    userId: string,
    limit: number,
  ): Promise<UserFailedRunRow[]> {
    const result = await this.databaseService.query<UserFailedRunRow>(
      `
        SELECT id, repo_full_name, branch, run_id::text AS run_id, stage, status,
               friendly_messages, created_at
          FROM workflow.ci_run_reports
         WHERE user_id = $1 AND status = 'failure'
         ORDER BY created_at DESC
         LIMIT $2;
      `,
      [userId, limit],
    );
    return result.rows;
  }
}
