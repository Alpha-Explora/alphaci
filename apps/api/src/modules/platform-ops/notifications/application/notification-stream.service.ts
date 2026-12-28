import type { NotificationStreamSnapshot } from '@alphaci/api-contracts';
import {
  Injectable,
  ServiceUnavailableException,
  HttpException,
  HttpStatus,
  type MessageEvent,
  type OnModuleDestroy,
} from '@nestjs/common';
import {
  defer,
  exhaustMap,
  filter,
  finalize,
  map,
  shareReplay,
  tap,
  timer,
  Subject,
  takeUntil,
  type Observable,
} from 'rxjs';
import {
  NotificationsService,
  type NotificationsChange,
} from './notifications.service';

export const NOTIFICATION_CHECK_MS = 5_000;

interface Reader {
  stream: Observable<MessageEvent>;
  subscribers: number;
}

@Injectable()
export class NotificationStreamService implements OnModuleDestroy {
  private readonly readers = new Map<string, Reader>();
  private readonly shutdown = new Subject<void>();
  readonly closed$ = this.shutdown.asObservable();
  constructor(private readonly notifications: NotificationsService) {}

  open(userId: string): Observable<MessageEvent> {
    return defer(() => {
      let reader = this.readers.get(userId);
      if (!reader) {
        if (this.readers.size >= 1000)
          throw new ServiceUnavailableException(
            'Notification streams are busy',
          );
        reader = { subscribers: 0, stream: this.changes(userId) };
        this.readers.set(userId, reader);
      }
      if (reader.subscribers >= 5)
        throw new HttpException(
          'Too many notification streams',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      reader.subscribers += 1;
      const active = reader;
      return reader.stream.pipe(
        takeUntil(this.closed$),
        finalize(() => {
          active.subscribers -= 1;
          if (active.subscribers === 0) this.readers.delete(userId);
        }),
      );
    });
  }

  onModuleDestroy(): void {
    this.shutdown.next();
    this.shutdown.complete();
  }

  private changes(userId: string): Observable<MessageEvent> {
    let seen: string | null = null;
    return timer(0, NOTIFICATION_CHECK_MS).pipe(
      exhaustMap(() => this.notifications.changeSince(userId, seen)),
      filter((change): change is NotificationsChange => change !== null),
      tap(({ marker }) => {
        seen = marker;
      }),
      map(({ notifications }) => ({
        data: {
          kind: 'snapshot',
          userId,
          notifications,
        } satisfies NotificationStreamSnapshot,
      })),
      shareReplay({ bufferSize: 1, refCount: true }),
    );
  }
}
