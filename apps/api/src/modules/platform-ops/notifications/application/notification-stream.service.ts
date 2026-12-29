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
export const NOTHING_HELD = '';

const REPLACED: MessageEvent = {
  type: 'replaced',
  data: {},
  retry: REPLACED_STREAM_RETRY_MS,
};

interface Position {
  seen: string | null;
  loaded: boolean;
  checkNow: Subject<void>;
}

interface Reader {
  stream: Observable<MessageEvent>;
  open: Set<Subject<void>>;
  position: Position;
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
    since: string | null = null,
  ): Observable<MessageEvent> {
    return defer(() => {
      const active = this.readerFor(userId, since);
      const replaced = new Subject<void>();
      let held = since;
      active.open.add(replaced);
      this.closeOldest(active);
      const news = active.stream.pipe(
        filter(({ id }) => id !== held),
        tap(({ id }) => {
          held = id ?? null;
        }),
      );
      return concat(
        merge(news, heartbeat).pipe(takeUntil(replaced)),
        of(REPLACED),
      ).pipe(
        map((event) => ({ ...event, id: held ?? NOTHING_HELD })),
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

  private readerFor(userId: string, since: string | null): Reader {
    const running = this.readers.get(userId);
    if (running) {
      this.catchUp(running.position, since);
      return running;
    }
    if (this.readers.size >= 1000)
      throw new ServiceUnavailableException('Notification streams are busy');
    const position: Position = {
      seen: since,
      loaded: false,
      checkNow: new Subject<void>(),
    };
    const reader = {
      open: new Set<Subject<void>>(),
      position,
      stream: this.changes(userId, position),
    };
    this.readers.set(userId, reader);
    return reader;
  }

  private catchUp(position: Position, since: string | null): void {
    if (position.loaded || position.seen === since) return;
    position.seen = null;
    position.checkNow.next();
  }

  private changes(
    userId: string,
    position: Position,
  ): Observable<MessageEvent> {
    return merge(timer(0, NOTIFICATION_CHECK_MS), position.checkNow).pipe(
      exhaustMap(() => this.notifications.changeSince(userId, position.seen)),
      filter((change): change is NotificationsChange => change !== null),
      tap(({ marker }) => {
        position.seen = marker;
        position.loaded = true;
      }),
      map(({ marker, notifications }) => ({
        id: marker,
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
