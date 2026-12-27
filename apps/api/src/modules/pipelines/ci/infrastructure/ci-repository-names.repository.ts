import { Injectable } from '@nestjs/common';

import type { SqlExecutor } from '#kernel/db/database.service';
import {
  isCaseOnlyRename,
  type RepositoryNameChange,
  type RepositoryNameHolder,
} from '#kernel/ports/repository-name.port';

@Injectable()
export class CiRepositoryNamesRepository implements RepositoryNameHolder {
  async renameRepository(
    change: RepositoryNameChange,
    db: SqlExecutor,
  ): Promise<void> {
    const { from, to } = change;
    if (!isCaseOnlyRename(change)) {
      await db.query(
        `DELETE FROM workflow.visual_baselines WHERE lower(repo_full_name) = lower($1);`,
        [to],
      );
    }
    for (const statement of [
      `UPDATE workflow.visual_baselines SET repo_full_name = $2 WHERE lower(repo_full_name) = lower($1);`,
      `UPDATE workflow.visual_run_snapshots SET repo_full_name = $2 WHERE lower(repo_full_name) = lower($1);`,
      `UPDATE workflow.visual_run_images SET repo_full_name = $2 WHERE lower(repo_full_name) = lower($1);`,
      `UPDATE workflow.playwright_live_runs SET repo_full_name = $2 WHERE lower(repo_full_name) = lower($1);`,
      `UPDATE workflow.ci_run_reports SET repo_full_name = $2 WHERE lower(repo_full_name) = lower($1);`,
    ]) {
      await db.query(statement, [from, to]);
    }
  }
}
