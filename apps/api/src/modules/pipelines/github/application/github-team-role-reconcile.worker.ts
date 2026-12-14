import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { AppConfig } from '#kernel/config/app.config';
import { DatabaseService } from '#kernel/db/database.service';
import { GithubTeamRoleService } from './github-team-role.service';

@Injectable()
export class GithubTeamRoleReconcileWorker
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(GithubTeamRoleReconcileWorker.name);
  private intervalHandle: ReturnType<typeof setInterval> | undefined;
  private running = false;

  constructor(
    private readonly configService: ConfigService,
    private readonly databaseService: DatabaseService,
    private readonly githubTeamRoleService: GithubTeamRoleService,
  ) {}

  onModuleInit(): void {
    const config = this.configService.getOrThrow<AppConfig>('app');
    const intervalMs = config.github.teamRoleReconcileIntervalMs;

    if (
      config.github.teamRoleSync !== 'enforce' ||
      !Number.isFinite(intervalMs) ||
      intervalMs <= 0 ||
      !this.databaseService.isEnabled()
    ) {
      return;
    }

    this.logger.log(
      `GitHub team role reconciliation every ${String(intervalMs)}ms.`,
    );

    this.intervalHandle = setInterval(() => {
      this.sweep().catch((error: unknown) => {
        this.logger.error(
          `Role reconciliation sweep failed: ${
            error instanceof Error ? error.message : JSON.stringify(error)
          }`,
        );
      });
    }, intervalMs);
  }

  onModuleDestroy(): void {
    if (this.intervalHandle) {
      clearInterval(this.intervalHandle);
    }
  }

  async sweep(): Promise<void> {
    if (this.running) {
      this.logger.debug('Skipping sweep — the previous one is still running.');
      return;
    }
    this.running = true;
    try {
      await this.githubTeamRoleService.reconcileAll();
    } finally {
      this.running = false;
    }
  }
}
