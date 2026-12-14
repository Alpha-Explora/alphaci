import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';

import { DatabaseService } from '#kernel/db/database.service';
import { QaRunsRepository } from '../../infrastructure/qa-runs.repository';
import { QaProjectContextService } from '../qa-checklists/qa-project-context.service';

export interface RepositoryRunsFilingResult {
  filedRuns: number;
  unfiledRepositories: string[];
}

@Injectable()
export class RepositoryRunsFilingService implements OnApplicationBootstrap {
  private readonly logger = new Logger(RepositoryRunsFilingService.name);

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly runs: QaRunsRepository,
    private readonly projectContext: QaProjectContextService,
  ) {}

  onApplicationBootstrap(): void {
    if (!this.databaseService.isEnabled()) return;
    this.file().then(
      ({ filedRuns }) => {
        if (filedRuns > 0)
          this.logger.log(
            `Filed ${String(filedRuns)} repository QA runs into their Project's QA history`,
          );
      },
      (error: unknown) => {
        this.logger.warn(
          `Repository QA runs were not filed into Project QA history: ${String(error)}`,
        );
      },
    );
  }

  async file(): Promise<RepositoryRunsFilingResult> {
    let filedRuns = 0;
    const unfiledRepositories: string[] = [];
    for (const projectId of await this.runs.listUnfiledRepositoryRunProjects()) {
      const folder =
        await this.projectContext.findProjectOfRepository(projectId);
      if (!folder) {
        unfiledRepositories.push(projectId);
        continue;
      }
      filedRuns += await this.runs.fileRepositoryRuns(
        projectId,
        folder.deliveryProjectId,
      );
    }
    return { filedRuns, unfiledRepositories };
  }
}
