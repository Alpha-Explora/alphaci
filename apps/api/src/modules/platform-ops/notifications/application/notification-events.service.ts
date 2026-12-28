import { Injectable } from '@nestjs/common';

import { NotificationsRepository } from '../infrastructure/notifications.repository';
import { NotificationSwitchService } from './notification-switch.service';

export interface NotificationEventInput {
  userId: string;
  projectId?: string | null;
  workspaceId?: string | null;
  sourceEventId?: string | null;
  eventCode: string;
  title: string;
  body: string;
}

@Injectable()
export class NotificationEventsService {
  constructor(
    private readonly repository: NotificationsRepository,
    private readonly notificationSwitch: NotificationSwitchService,
  ) {}

  async record(input: NotificationEventInput): Promise<void> {
    if (!(await this.notificationSwitch.isOn())) {
      return;
    }

    const preferences = await this.repository.getPreferences(input.userId);
    if (!preferences.inAppEnabled) {
      return;
    }

    await this.repository.createForUser(input);
  }
}
