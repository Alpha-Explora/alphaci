import { Injectable } from '@nestjs/common';

import { NotificationsRepository } from '../infrastructure/notifications.repository';
import type {
  NotificationPreferences,
  NotificationsResponse,
} from '../notifications.types';
import { NotificationSwitchService } from './notification-switch.service';

const NOTIFICATIONS_OFF: NotificationsResponse = {
  enabled: false,
  items: [],
  unreadCount: 0,
};
const OFF_MARKER = 'off';

export interface NotificationsChange {
  marker: string;
  notifications: NotificationsResponse;
}

@Injectable()
export class NotificationsService {
  constructor(
    private readonly repository: NotificationsRepository,
    private readonly notificationSwitch: NotificationSwitchService,
  ) {}

  async listForUser(userId: string): Promise<NotificationsResponse> {
    const on =
      (await this.notificationSwitch.isOn()) &&
      (await this.repository.isInAppEnabled(userId));
    return on ? this.repository.listForUser(userId) : NOTIFICATIONS_OFF;
  }

  async changeSince(
    userId: string,
    seen: string | null,
  ): Promise<NotificationsChange | null> {
    const marker = (await this.notificationSwitch.isOn())
      ? ((await this.repository.changeMarker(userId)) ?? OFF_MARKER)
      : OFF_MARKER;
    if (marker === seen) return null;
    return {
      marker,
      notifications:
        marker === OFF_MARKER
          ? NOTIFICATIONS_OFF
          : await this.repository.listForUser(userId),
    };
  }

  markRead(userId: string, id: string): Promise<{ id: string; read: true }> {
    return this.repository.markRead(userId, id);
  }

  getPreferences(userId: string): Promise<NotificationPreferences> {
    return this.repository.getPreferences(userId);
  }

  updatePreferences(
    userId: string,
    input: { inAppEnabled?: boolean; emailEnabled?: boolean },
  ): Promise<NotificationPreferences> {
    return this.repository.updatePreferences(userId, input);
  }
}
