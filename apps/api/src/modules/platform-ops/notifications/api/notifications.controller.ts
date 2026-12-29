import type { NotificationsListResponse } from '@alphaci/api-contracts';
import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Req,
  Sse,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import {
  EMPTY,
  fromEvent,
  interval,
  map,
  merge,
  mergeMap,
  takeUntil,
  timer,
} from 'rxjs';
import { NotificationStreamService } from '../application/notification-stream.service';

import {
  CapabilityGuard,
  RequiresCapability,
} from '#kernel/composition/index.js';
import { SessionAuthGuard } from '#kernel/auth/session-auth.guard';
import { QueryString } from '#kernel/http/query-string.decorator';
import { NotificationsService } from '../application/notifications.service';
import { UpdateNotificationPreferencesDto } from './dto/update-notification-preferences.dto';

@Controller('notifications')
@UseGuards(SessionAuthGuard, CapabilityGuard)
@RequiresCapability('platform.notifications')
export class NotificationsController {
  constructor(
    private readonly notificationsService: NotificationsService,
    private readonly streams: NotificationStreamService,
  ) {}

  @Sse('stream')
  stream(
    @Req() req: Request,
    @Headers('last-event-id') lastEventId?: string,
    @QueryString('since') since?: string,
  ) {
    const userId = this.requireUserId(req);
    const heartbeat = interval(15000).pipe(
      mergeMap(
        () =>
          new Promise<void>((resolve, reject) => {
            req.sessionStore.get(req.sessionID, (error, session) => {
              if (
                error ||
                !session ||
                (session.user?.id ?? session.userId) !== userId
              ) {
                reject(new UnauthorizedException('Session ended'));
              } else resolve();
            });
          }),
      ),
      map(() => ({ type: 'heartbeat', data: {} })),
    );
    const left = req.res ? fromEvent(req.res, 'close') : EMPTY;
    return this.streams
      .open(userId, heartbeat, lastEventId || since || null)
      .pipe(takeUntil(merge(timer(300000), left)));
  }

  @Get()
  list(@Req() req: Request): Promise<NotificationsListResponse> {
    const userId = req.session.user?.id ?? req.session.userId;
    if (!userId) {
      throw new UnauthorizedException('Authentication required');
    }
    return this.notificationsService
      .listForUser(userId)
      .then((notifications) => ({ ...notifications, userId }));
  }

  @Post(':id/read')
  markRead(@Req() req: Request, @Param('id') id: string) {
    const userId = this.requireUserId(req);
    return this.notificationsService.markRead(userId, id);
  }

  @Get('preferences')
  getPreferences(@Req() req: Request) {
    return this.notificationsService.getPreferences(this.requireUserId(req));
  }

  @Patch('preferences')
  updatePreferences(
    @Req() req: Request,
    @Body() body: UpdateNotificationPreferencesDto,
  ) {
    return this.notificationsService.updatePreferences(
      this.requireUserId(req),
      body,
    );
  }

  private requireUserId(req: Request): string {
    const userId = req.session.user?.id ?? req.session.userId;
    if (!userId) {
      throw new UnauthorizedException('Authentication required');
    }
    return userId;
  }
}
