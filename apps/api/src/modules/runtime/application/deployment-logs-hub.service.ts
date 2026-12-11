import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Observable, type Subscriber } from 'rxjs';

import type {
  DeploymentLogLine,
  DeploymentLogsQuery,
  DeploymentLogsResponse,
  DeploymentLogsSource,
  LogFilterKey,
} from '../core/deployment-logs.types';
import { ProviderRateLimitedError } from '../core/provider-rate-limited.error';
import {
  advanceAppendCursor,
  type AppendCursor,
} from './deployment-logs-append-cursor';
import { ProviderCooldownRegistry } from './provider-cooldown.registry';
import { ShortTtlCoalescer } from './short-ttl-coalescer';

export const LOG_STREAM_POLL_INTERVAL_MS = 5_000;

export const APPEND_TICK_PAGE_CAP = 5;

const LOG_PAGE_LIMIT = 100;

const LEGACY_SHARE_TTL_MS = LOG_STREAM_POLL_INTERVAL_MS - 500;

export interface DeploymentLogsReader {
  provider: string;
  filters: LogFilterKey[];
  bucketKey: string;
  targetKey: string;
  read(query: DeploymentLogsQuery): Promise<DeploymentLogsResponse>;
}

import type {
  DeploymentLogStreamEvent,
  LegacyDeploymentLogStreamEvent,
} from '@alphaci/api-contracts';

export type {
  DeploymentLogStreamEvent,
  LegacyDeploymentLogStreamEvent,
} from '@alphaci/api-contracts';

interface TailSubscriber {
  out: Subscriber<DeploymentLogStreamEvent>;
  cursor: AppendCursor | null;
  floor: string;
  busy: boolean;
  announcedUntil: number;
}

interface TailPoller {
  key: string;
  reader: DeploymentLogsReader;
  tickFilters: DeploymentLogsQuery;
  subscribers: Set<TailSubscriber>;
  timer: ReturnType<typeof setInterval>;
  running: boolean;
}

@Injectable()
export class DeploymentLogsHubService implements OnModuleDestroy {
  private readonly logger = new Logger(DeploymentLogsHubService.name);
  private readonly cooldowns = new ProviderCooldownRegistry();
  private readonly reads = new ShortTtlCoalescer<DeploymentLogsResponse>();
  private readonly pollers = new Map<string, TailPoller>();

  onModuleDestroy(): void {
    for (const poller of this.pollers.values()) {
      clearInterval(poller.timer);
    }
    this.pollers.clear();
  }

  async read(
    reader: DeploymentLogsReader,
    query: DeploymentLogsQuery,
    ttlMs = 0,
  ): Promise<DeploymentLogsResponse> {
    const remaining = this.cooldowns.remainingMs(reader.bucketKey);
    if (remaining > 0) {
      throw new ProviderRateLimitedError(reader.provider, remaining);
    }

    return this.reads.run(
      `${reader.targetKey}|${stableKey(query)}`,
      ttlMs,
      async () => {
        try {
          const response = await reader.read(query);
          if (response.source === 'live') {
            this.cooldowns.recordSuccess(reader.bucketKey);
          }

          return response;
        } catch (err) {
          if (err instanceof ProviderRateLimitedError) {
            throw this.openCooldown(reader, err);
          }
          throw err;
        }
      },
    );
  }

  appendStream(
    reader: DeploymentLogsReader,
    filters: DeploymentLogsQuery,
  ): Observable<DeploymentLogStreamEvent> {
    return new Observable<DeploymentLogStreamEvent>((out) => {
      const closedWindow = Boolean(filters.endTime);
      const snapshotEndTime = filters.endTime ?? new Date().toISOString();
      let disposed = false;
      let retryTimer: ReturnType<typeof setTimeout> | undefined;
      let leaveTail: (() => void) | undefined;

      const loadSnapshot = async (): Promise<void> => {
        try {
          const snapshot = await this.read(reader, {
            ...filters,
            endTime: snapshotEndTime,
            direction: 'backward',
            limit: LOG_PAGE_LIMIT,
          });
          if (disposed) {
            return;
          }
          out.next({ kind: 'snapshot', ...snapshot });
          if (closedWindow) {
            out.complete();
            return;
          }
          leaveTail = this.joinTail(
            reader,
            filters,
            advanceAppendCursor(null, snapshot.logs).cursor,
            snapshotEndTime,
            out,
          );
        } catch (err) {
          if (disposed) {
            return;
          }
          if (err instanceof ProviderRateLimitedError) {
            out.next(rateLimitedEvent(err.retryAfterMs));
            retryTimer = setTimeout(() => {
              void loadSnapshot();
            }, err.retryAfterMs);
            return;
          }
          out.next(unavailableEvent(err));
          out.complete();
        }
      };

      void loadSnapshot();

      return () => {
        disposed = true;
        if (retryTimer) {
          clearTimeout(retryTimer);
        }
        leaveTail?.();
      };
    });
  }

  legacyStream(
    reader: DeploymentLogsReader,
    filters: DeploymentLogsQuery,
  ): Observable<LegacyDeploymentLogStreamEvent> {
    return new Observable<LegacyDeploymentLogStreamEvent>((out) => {
      let disposed = false;
      let busy = false;
      let announcedUntil = 0;

      const announce = (until: number, retryAfterMs: number): void => {
        if (announcedUntil !== until) {
          announcedUntil = until;
          out.next({
            source: 'live',
            rateLimited: true,
            retryAfterMs,
            logs: [],
          });
        }
      };

      const tick = async (): Promise<void> => {
        if (busy) {
          return;
        }
        busy = true;
        try {
          const until = this.cooldowns.untilMs(reader.bucketKey);
          if (until > 0) {
            announce(until, until - Date.now());
            return;
          }
          const result = await this.read(reader, filters, LEGACY_SHARE_TTL_MS);
          if (!disposed) {
            out.next(result);
          }
        } catch (err) {
          if (disposed) {
            return;
          }
          if (err instanceof ProviderRateLimitedError) {
            announce(
              this.cooldowns.untilMs(reader.bucketKey),
              err.retryAfterMs,
            );
            return;
          }
          out.next({
            source: 'simulated',
            reason: err instanceof Error ? err.message : String(err),
            logs: [],
          });
          out.complete();
        } finally {
          busy = false;
        }
      };

      void tick();
      const timer = setInterval(() => {
        void tick();
      }, LOG_STREAM_POLL_INTERVAL_MS);
      unrefTimer(timer);

      return () => {
        disposed = true;
        clearInterval(timer);
      };
    });
  }

  get activePollerCount(): number {
    return this.pollers.size;
  }

  private openCooldown(
    reader: DeploymentLogsReader,
    error: ProviderRateLimitedError,
  ): ProviderRateLimitedError {
    const { retryAfterMs, started } = this.cooldowns.trip(
      reader.bucketKey,
      error.retryAfterMs,
    );
    if (started) {
      this.logger.warn(
        `${error.provider} rate limit hit for ${reader.bucketKey}; pausing log reads for ${String(Math.ceil(retryAfterMs / 1000))}s`,
      );
    }

    return new ProviderRateLimitedError(error.provider, retryAfterMs);
  }

  private joinTail(
    reader: DeploymentLogsReader,
    filters: DeploymentLogsQuery,
    cursor: AppendCursor | null,
    floor: string,
    out: Subscriber<DeploymentLogStreamEvent>,
  ): () => void {
    const tickFilters: DeploymentLogsQuery = {
      ...(filters.type ? { type: filters.type } : {}),
      ...(filters.level ? { level: filters.level } : {}),
      ...(filters.text ? { text: filters.text } : {}),
      ...(filters.instance ? { instance: filters.instance } : {}),
    };
    const key = `${reader.targetKey}|${stableKey(tickFilters)}`;
    const subscriber: TailSubscriber = {
      out,
      cursor,
      floor,
      busy: false,
      announcedUntil: 0,
    };

    let poller = this.pollers.get(key);
    if (!poller) {
      const created: TailPoller = {
        key,
        reader,
        tickFilters,
        subscribers: new Set(),
        running: false,
        timer: setInterval(() => {
          void this.tick(created);
        }, LOG_STREAM_POLL_INTERVAL_MS),
      };
      unrefTimer(created.timer);
      this.pollers.set(key, created);
      poller = created;
    }
    poller.subscribers.add(subscriber);

    const until = this.cooldowns.untilMs(reader.bucketKey);
    if (until > 0) {
      this.announce(subscriber, until, until - Date.now());
    }

    const joined = poller;
    return () => {
      joined.subscribers.delete(subscriber);
      if (joined.subscribers.size === 0) {
        clearInterval(joined.timer);
        if (this.pollers.get(key) === joined) {
          this.pollers.delete(key);
        }
      }
    };
  }

  private async tick(poller: TailPoller): Promise<void> {
    if (poller.running) {
      return;
    }
    poller.running = true;
    try {
      const until = this.cooldowns.untilMs(poller.reader.bucketKey);
      if (until > 0) {
        this.announceAll(poller, until, until - Date.now());
        return;
      }

      let shared: DeploymentLogsResponse;
      try {
        shared = await this.read(poller.reader, {
          ...poller.tickFilters,
          direction: 'backward',
          limit: LOG_PAGE_LIMIT,
        });
      } catch (err) {
        if (err instanceof ProviderRateLimitedError) {
          this.announceAll(
            poller,
            this.cooldowns.untilMs(poller.reader.bucketKey),
            err.retryAfterMs,
          );
        } else {
          for (const subscriber of [...poller.subscribers]) {
            subscriber.out.next(unavailableEvent(err));
          }
        }
        return;
      }

      await Promise.all(
        [...poller.subscribers].map((subscriber) =>
          this.serve(poller, subscriber, shared),
        ),
      );
    } finally {
      poller.running = false;
    }
  }

  private async serve(
    poller: TailPoller,
    subscriber: TailSubscriber,
    shared: DeploymentLogsResponse,
  ): Promise<void> {
    if (subscriber.busy) {
      return;
    }
    subscriber.busy = true;
    try {
      if (shared.source === 'unavailable') {
        subscriber.out.next(unavailableEvent(undefined, shared.reason));
        return;
      }

      const floor = subscriber.cursor?.time ?? subscriber.floor;
      const oldest = shared.logs[0];
      if (
        shared.hasMore &&
        oldest &&
        Date.parse(oldest.timestamp) >= Date.parse(floor)
      ) {
        await this.catchUp(poller, subscriber, floor);
        return;
      }

      const fresh = shared.logs.filter(
        (line) => Date.parse(line.timestamp) >= Date.parse(floor),
      );
      const { cursor, appended } = advanceAppendCursor(
        subscriber.cursor,
        fresh,
      );
      subscriber.cursor = cursor;
      if (appended.length > 0) {
        subscriber.out.next({
          kind: 'append',
          source: shared.source,
          logs: appended,
        });
      }
    } finally {
      subscriber.busy = false;
    }
  }

  private async catchUp(
    poller: TailPoller,
    subscriber: TailSubscriber,
    floor: string,
  ): Promise<void> {
    let cursor = subscriber.cursor;
    let startTime = floor;
    let more = true;
    let pages = 0;
    let source: DeploymentLogsSource = 'live';
    const collected: DeploymentLogLine[] = [];
    let failure: unknown;
    let failureReason: string | undefined;

    while (more && pages < APPEND_TICK_PAGE_CAP) {
      pages += 1;
      let page: DeploymentLogsResponse;
      try {
        page = await this.read(poller.reader, {
          ...poller.tickFilters,
          startTime,
          direction: 'forward',
          limit: LOG_PAGE_LIMIT,
        });
      } catch (err) {
        failure = err;
        break;
      }

      source = page.source;
      if (page.source === 'unavailable') {
        failureReason = page.reason;
        failure = page;
        break;
      }

      const next = advanceAppendCursor(cursor, page.logs);
      cursor = next.cursor;
      collected.push(...next.appended);
      if (next.cursor) {
        startTime = next.cursor.time;
      }
      more = page.hasMore;
    }

    subscriber.cursor = cursor;
    if (collected.length > 0) {
      subscriber.out.next({ kind: 'append', source, logs: collected });
    }
    if (failure instanceof ProviderRateLimitedError) {
      this.announce(
        subscriber,
        this.cooldowns.untilMs(poller.reader.bucketKey),
        failure.retryAfterMs,
      );
    } else if (failure) {
      subscriber.out.next(unavailableEvent(failure, failureReason));
    }
  }

  private announceAll(
    poller: TailPoller,
    until: number,
    retryAfterMs: number,
  ): void {
    for (const subscriber of [...poller.subscribers]) {
      this.announce(subscriber, until, retryAfterMs);
    }
  }

  private announce(
    subscriber: TailSubscriber,
    until: number,
    retryAfterMs: number,
  ): void {
    if (subscriber.announcedUntil === until) {
      return;
    }
    subscriber.announcedUntil = until;
    subscriber.out.next(rateLimitedEvent(retryAfterMs));
  }
}

function rateLimitedEvent(retryAfterMs: number): DeploymentLogStreamEvent {
  return {
    kind: 'status',
    source: 'live',
    rateLimited: true,
    retryAfterMs,
  };
}

function unavailableEvent(
  error: unknown,
  reason?: string,
): DeploymentLogStreamEvent {
  return {
    kind: 'status',
    source: 'unavailable',
    reason:
      reason ??
      (error instanceof Error
        ? error.message
        : typeof error === 'string'
          ? error
          : undefined),
  };
}

function stableKey(query: DeploymentLogsQuery): string {
  return JSON.stringify(
    Object.entries(query)
      .filter(([, value]) => value !== undefined)
      .sort(([a], [b]) => a.localeCompare(b)),
  );
}

function unrefTimer(timer: ReturnType<typeof setInterval>): void {
  (timer as { unref?: () => void }).unref?.();
}
