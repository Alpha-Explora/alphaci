import { Inject, Injectable } from '@nestjs/common';

import {
  DEPLOYMENT_CAPABILITY_RESOLVER,
  type CapabilityResolverPort,
} from '#kernel/composition/capability-resolver.port.js';
import { conflict } from '#kernel/http/coded-errors';
import type {
  NotificationSwitch,
  NotificationSwitchPort,
} from '#kernel/ports/notification-switch.port';
import { NotificationSwitchRepository } from '../infrastructure/notification-switch.repository';

export const SWITCH_RECHECK_MS = 30_000;

@Injectable()
export class NotificationSwitchService implements NotificationSwitchPort {
  private known: { on: boolean; readAt: number } | null = null;

  constructor(
    private readonly repository: NotificationSwitchRepository,
    @Inject(DEPLOYMENT_CAPABILITY_RESOLVER)
    private readonly capabilityResolver: CapabilityResolverPort,
  ) {}

  async isOn(): Promise<boolean> {
    if (!this.available()) return false;
    if (this.known && Date.now() - this.known.readAt < SWITCH_RECHECK_MS)
      return this.known.on;
    const { enabled } = await this.repository.read();
    this.known = { on: enabled, readAt: Date.now() };
    return enabled;
  }

  async read(): Promise<NotificationSwitch> {
    return {
      available: this.available(),
      ...(await this.repository.read()),
    };
  }

  async set(
    enabled: boolean,
    actor: { id: string; login: string | null },
  ): Promise<NotificationSwitch> {
    if (!this.available()) {
      throw conflict(
        'NOTIFICATIONS_OFF_ON_SERVER',
        'Notifications are turned off in the server settings.',
      );
    }
    const saved = await this.repository.save(enabled, actor);
    this.known = { on: saved.enabled, readAt: Date.now() };
    return { available: true, ...saved };
  }

  private available(): boolean {
    return this.capabilityResolver.deployment().has('platform.notifications');
  }
}
