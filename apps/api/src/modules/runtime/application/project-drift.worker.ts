import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';

import { DatabaseService } from '#kernel/db/database.service';
import { ProjectDriftService } from './project-drift.service';

export const FIRST_CHECK_MS = 2 * 60_000;
export const CHECK_INTERVAL_MS = 6 * 60 * 60_000;

@Injectable()
export class ProjectDriftWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ProjectDriftWorker.name);
  private timer: ReturnType<typeof setTimeout> | undefined;
  private stopped = false;

  constructor(
    private readonly database: DatabaseService,
    private readonly drift: ProjectDriftService,
  ) {}

  onModuleInit(): void {
    if (this.database.isEnabled()) this.schedule(FIRST_CHECK_MS);
  }

  onModuleDestroy(): void {
    this.stopped = true;
    clearTimeout(this.timer);
  }

  private schedule(delayMs: number): void {
    if (this.stopped) return;
    this.timer = setTimeout(() => void this.check(), delayMs);
    this.timer.unref();
  }

  private async check(): Promise<void> {
    try {
      await this.drift.checkAll();
    } catch (error) {
      this.logger.warn(`Health checks did not run: ${String(error)}`);
    } finally {
      this.schedule(CHECK_INTERVAL_MS);
    }
  }
}
