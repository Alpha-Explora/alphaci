import type { NotificationStreamSnapshot } from '@alphaci/api-contracts';
import {
  Injectable,
  ServiceUnavailableException,
  type MessageEvent,
  type OnModuleDestroy,
} from '@nestjs/common';
import {
  concat,
  defer,
  EMPTY,
  exhaustMap,
  filter,
  finalize,
  map,
  merge,
  of,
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
export const MAX_STREAMS_PER_PERSON = 5;
export const REPLACED_STREAM_RETRY_MS = 60_000;

const REPLACED: MessageEvent = {
  type: 'replaced',
  data: {},
  retry: REPLACED_STREAM_RETRY_MS,
};

interface Reader {
  stream: Observable<MessageEvent>;
  open: Set<Subject<void>>;
}

@Injectable()
export class NotificationStreamService implements OnModuleDestroy {
  private readonly readers = new Map<string, Reader>();
  private readonly shutdown = new Subject<void>();
  readonly closed$ = this.shutdown.asObservable();
  constructor(private readonly notifications: NotificationsService) {}

  open(
    userId: string,
    heartbeat: Observable<MessageEvent> = EMPTY,
  ): Observable<MessageEvent> {
    return defer(() => {
      let reader = this.readers.get(userId);
      if (!reader) {
        if (this.readers.size >= 1000)
          throw new ServiceUnavailableException(
            'Notification streams are busy',
          );
        reader = { open: new Set(), stream: this.changes(userId) };
        this.readers.set(userId, reader);
      }
      const active = reader;
      const replaced = new Subject<void>();
      active.open.add(replaced);
      this.closeOldest(active);
      return concat(
        merge(active.stream, heartbeat).pipe(takeUntil(replaced)),
        of(REPLACED),
      ).pipe(
        takeUntil(this.closed$),
        finalize(() => {
          active.open.delete(replaced);
          if (active.open.size === 0 && this.readers.get(userId) === active)
            this.readers.delete(userId);
        }),
      );
    });
  }

  onModuleDestroy(): void {
    this.shutdown.next();
    this.shutdown.complete();
  }

  private closeOldest({ open }: Reader): void {
    if (open.size <= MAX_STREAMS_PER_PERSON) return;
    const [oldest] = open;
    if (!oldest) return;
    open.delete(oldest);
    oldest.next();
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
