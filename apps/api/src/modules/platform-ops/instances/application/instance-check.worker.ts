import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';

import {
  CAPABILITY_RESOLVER,
  type CapabilityResolverPort,
} from '#kernel/composition/capability-resolver.port.js';
import { DatabaseService } from '#kernel/db/database.service';
import { InstancesService } from './instances.service';

export const CHECK_INTERVAL_MS = 60_000;

@Injectable()
export class InstanceCheckWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(InstanceCheckWorker.name);
  private timer: ReturnType<typeof setInterval> | undefined;
  private running = false;

  constructor(
    private readonly database: DatabaseService,
    private readonly instances: InstancesService,
    @Inject(CAPABILITY_RESOLVER)
    private readonly capabilities: CapabilityResolverPort,
  ) {}

  onModuleInit(): void {
    if (
      !this.database.isEnabled() ||
      !this.capabilities.deployment().has('platform.instances')
    )
      return;
    this.timer = setInterval(() => void this.run(), CHECK_INTERVAL_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  async run(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await this.instances.checkDue();
    } catch (error) {
      this.logger.warn(
        `Instance checks failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    } finally {
      this.running = false;
    }
  }
}
