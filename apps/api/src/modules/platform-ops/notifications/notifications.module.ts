import { Module } from '@nestjs/common';

import { SessionAuthGuard } from '#kernel/auth/session-auth.guard';
import { DatabaseModule } from '#kernel/db/database.module';
import { NOTIFICATION_SWITCH } from '#kernel/ports/notification-switch.port';
import { NotificationsController } from './api/notifications.controller';
import { NotificationEventsService } from './application/notification-events.service';
import { NotificationsRepository } from './infrastructure/notifications.repository';
import { NotificationsService } from './application/notifications.service';
import { NotificationStreamService } from './application/notification-stream.service';
import { NotificationSwitchService } from './application/notification-switch.service';
import { NotificationSwitchRepository } from './infrastructure/notification-switch.repository';

@Module({
  imports: [DatabaseModule],
  controllers: [NotificationsController],
  providers: [
    NotificationsRepository,
    NotificationSwitchRepository,
    NotificationSwitchService,
    { provide: NOTIFICATION_SWITCH, useExisting: NotificationSwitchService },
    NotificationsService,
    NotificationStreamService,
    NotificationEventsService,
    SessionAuthGuard,
  ],
  exports: [
    NotificationsService,
    NotificationEventsService,
    NotificationSwitchService,
    NOTIFICATION_SWITCH,
  ],
})
export class NotificationsModule {}
