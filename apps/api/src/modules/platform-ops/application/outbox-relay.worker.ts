import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';

import { DatabaseService } from '#kernel/db/database.service';
import { OutboxRelayService } from './outbox-relay.service';

export const DEFAULT_OUTBOX_RELAY_INTERVAL_MS = 15_000;

@Injectable()
export class OutboxRelayWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OutboxRelayWorker.name);
  private intervalHandle: ReturnType<typeof setInterval> | undefined;
  private running = false;

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly relay: OutboxRelayService,
  ) {}

  onModuleInit(): void {
    const intervalMs = resolveOutboxRelayIntervalMs(
      process.env['OUTBOX_RELAY_INTERVAL_MS'],
    );

    if (intervalMs === 0 || !this.databaseService.isEnabled()) {
      return;
    }

    this.logger.log(
      `Delivering audit and notification events every ${String(intervalMs)}ms.`,
    );

    this.intervalHandle = setInterval(() => {
      this.deliver().catch((error: unknown) => {
        this.logger.error(
          `Outbox delivery pass failed: ${
            error instanceof Error ? error.message : JSON.stringify(error)
          }`,
        );
      });
    }, intervalMs);

    this.intervalHandle.unref();
  }

  onModuleDestroy(): void {
    if (this.intervalHandle) {
      clearInterval(this.intervalHandle);
      this.intervalHandle = undefined;
    }
  }

  async deliver(): Promise<number> {
    if (this.running) {
      return 0;
    }

    this.running = true;
    try {
      let delivered = await this.relay.processPlatformEventsOnce();
      if (process.env['HIERARCHY_GITHUB_SYNC_MODE'] === 'live') {
        delivered += await this.relay.processHierarchyEventsOnce();
      }
      if (delivered > 0) {
        this.logger.log(`Delivered ${String(delivered)} outbox event(s).`);
      }
      return delivered;
    } finally {
      this.running = false;
    }
  }
}

export function resolveOutboxRelayIntervalMs(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === '') {
    return DEFAULT_OUTBOX_RELAY_INTERVAL_MS;
  }

  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) {
    return DEFAULT_OUTBOX_RELAY_INTERVAL_MS;
  }

  return Math.floor(value);
}
