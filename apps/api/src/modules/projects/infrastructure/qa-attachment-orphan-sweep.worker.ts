import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { AppConfig } from '#kernel/config/app.config.js';
import { DatabaseService } from '#kernel/db/database.service.js';
import {
  PostgresQaAttachmentOrphanSweep,
  QA_ORPHAN_SWEEP_BATCH_SIZE,
} from './qa-attachment-orphan-sweep.postgres';

export const QA_ORPHAN_SWEEP_INTERVAL_MS = 15 * 60 * 1000;

export const QA_ORPHAN_SWEEP_MAX_PASSES_PER_TICK = 10;

@Injectable()
export class QaAttachmentOrphanSweepWorker
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(QaAttachmentOrphanSweepWorker.name);
  private intervalHandle: ReturnType<typeof setInterval> | undefined;
  private running = false;

  constructor(
    private readonly configService: ConfigService,
    private readonly databaseService: DatabaseService,
    private readonly sweep: PostgresQaAttachmentOrphanSweep,
  ) {}

  onModuleInit(): void {
    const config = this.configService.getOrThrow<AppConfig>('app');
    if (
      config.storage.driver !== 'postgres' ||
      !this.databaseService.isEnabled()
    ) {
      return;
    }

    this.logger.log(
      `Sweeping orphaned QA screenshot bytes every ${String(QA_ORPHAN_SWEEP_INTERVAL_MS)}ms.`,
    );

    this.intervalHandle = setInterval(() => {
      this.sweepOrphans().catch((error: unknown) => {
        this.logger.error(
          `Orphaned QA bytes sweep failed: ${
            error instanceof Error ? error.message : JSON.stringify(error)
          }`,
        );
      });
    }, QA_ORPHAN_SWEEP_INTERVAL_MS);

    this.intervalHandle.unref();
  }

  onModuleDestroy(): void {
    if (this.intervalHandle) {
      clearInterval(this.intervalHandle);
      this.intervalHandle = undefined;
    }
  }

  async sweepOrphans(): Promise<number> {
    if (this.running) {
      return 0;
    }

    this.running = true;
    try {
      let total = 0;
      for (
        let pass = 0;
        pass < QA_ORPHAN_SWEEP_MAX_PASSES_PER_TICK;
        pass += 1
      ) {
        const deleted = await this.sweep.sweepOnce(QA_ORPHAN_SWEEP_BATCH_SIZE);
        if (deleted === null) {
          this.logger.debug('Another replica holds the orphan sweep lock.');
          break;
        }
        total += deleted;
        if (deleted < QA_ORPHAN_SWEEP_BATCH_SIZE) {
          break;
        }
      }
      if (total > 0) {
        this.logger.log(
          `Deleted ${String(total)} orphaned QA screenshot object(s).`,
        );
      }
      return total;
    } finally {
      this.running = false;
    }
  }
}
