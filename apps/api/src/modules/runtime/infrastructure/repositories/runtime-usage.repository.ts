import { Injectable } from '@nestjs/common';

import { DatabaseService } from '#kernel/db/database.service';
import type {
  RuntimeUsageCounts,
  RuntimeUsageLookup,
} from '#kernel/ports/user-footprint.port';

@Injectable()
export class RuntimeUsageRepository implements RuntimeUsageLookup {
  constructor(private readonly databaseService: DatabaseService) {}

  async countProjectUsage(
    projectIds: readonly string[],
  ): Promise<RuntimeUsageCounts> {
    if (projectIds.length === 0) {
      return {
        deploymentTargets: 0,
        envKeys: 0,
        managedTargetsByProvider: new Map(),
      };
    }
    const ids = [...projectIds];
    const [targets, envKeys] = await Promise.all([
      this.databaseService.query<{
        provider: string;
        ownership_mode: string;
        count: number;
      }>(
        `
          SELECT provider, ownership_mode, COUNT(*)::int AS count
            FROM env_provisioning.project_deployment_targets
           WHERE project_id = ANY($1::uuid[])
           GROUP BY provider, ownership_mode;
        `,
        [ids],
      ),
      this.databaseService.query<{ count: number }>(
        `
          SELECT COUNT(*)::int AS count
            FROM env_provisioning.project_env_var_metadata
           WHERE project_id = ANY($1::uuid[])
             AND removed_at IS NULL;
        `,
        [ids],
      ),
    ]);
    const managedTargetsByProvider = new Map<string, number>();
    let deploymentTargets = 0;
    for (const row of targets.rows) {
      deploymentTargets += row.count;
      if (row.ownership_mode === 'flowci_managed') {
        managedTargetsByProvider.set(
          row.provider,
          (managedTargetsByProvider.get(row.provider) ?? 0) + row.count,
        );
      }
    }
    return {
      deploymentTargets,
      envKeys: envKeys.rows[0]?.count ?? 0,
      managedTargetsByProvider,
    };
  }

  async countManagedTargets(providerId: string): Promise<number> {
    const result = await this.databaseService.query<{ count: number }>(
      `
        SELECT COUNT(*)::int AS count
          FROM env_provisioning.project_deployment_targets
         WHERE ownership_mode = 'flowci_managed' AND provider = $1;
      `,
      [providerId],
    );
    return result.rows[0]?.count ?? 0;
  }
}
