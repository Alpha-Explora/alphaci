import { Injectable, type OnModuleInit } from '@nestjs/common';

import {
  OutboxRepository,
  type PendingOutboxEvent,
  type OutboxProcessingOptions,
  resolveOutboxProcessingTiming,
} from '#kernel/events/outbox.repository';
import {
  OutboxDispatcher,
  type OutboxTopicHandler,
} from '#kernel/events/outbox-dispatcher';
import { OUTBOX_TOPICS } from '#kernel/events/outbox-topics';
import {
  decodePlatformEvent,
  PLATFORM_EVENT_TOPICS,
} from '#kernel/events/platform-event.registry';
import { AuditEventsService } from '../audit/application/audit-events.service';
import { NotificationEventsService } from '../notifications/application/notification-events.service';

@Injectable()
export class OutboxRelayService implements OnModuleInit, OutboxTopicHandler {
  readonly topics = Object.values(PLATFORM_EVENT_TOPICS);

  constructor(
    private readonly outboxRepository: OutboxRepository,
    private readonly dispatcher: OutboxDispatcher,
    private readonly auditEventsService: AuditEventsService,
    private readonly notificationEventsService: NotificationEventsService,
  ) {}

  onModuleInit(): void {
    this.dispatcher.register(this);
  }

  async processPendingOnce(limit = 50): Promise<number> {
    return this.outboxRepository.processPending(
      (event) => this.dispatcher.dispatch(event),
      limit,
      this.dispatcher.topics(),
      this.processingOptions(),
    );
  }

  async processPlatformEventsOnce(limit = 50): Promise<number> {
    return this.outboxRepository.processPending(
      (event) => this.handle(event),
      limit,
      this.topics,
      this.processingOptions(),
    );
  }

  async processNotificationEventsOnce(limit = 50): Promise<number> {
    return this.outboxRepository.processPending(
      (event) => this.handle(event),
      limit,
      [PLATFORM_EVENT_TOPICS.notificationRequested],
      this.processingOptions(),
    );
  }

  async processHierarchyEventsOnce(limit = 50): Promise<number> {
    const registered = new Set(this.dispatcher.topics());
    const topics = [
      OUTBOX_TOPICS.hierarchyAssignmentGrant,
      OUTBOX_TOPICS.hierarchyAssignmentRevoke,
    ].filter((topic) => registered.has(topic));
    if (topics.length === 0) {
      return 0;
    }
    return this.outboxRepository.processPending(
      (event) => this.dispatcher.dispatch(event),
      limit,
      topics,
      this.processingOptions(),
    );
  }

  async handle(event: PendingOutboxEvent): Promise<void> {
    const decoded = decodePlatformEvent(event.topic, event.payload);

    switch (decoded.topic) {
      case PLATFORM_EVENT_TOPICS.auditRecorded:
        await this.auditEventsService.recordProjectEvent(decoded.payload);
        return;
      case PLATFORM_EVENT_TOPICS.notificationRequested:
        await this.notificationEventsService.record({
          ...decoded.payload,
          sourceEventId: event.id,
        });
        return;
      default:
        throw new Error(`Unsupported platform event topic '${event.topic}'`);
    }
  }

  private processingOptions(): OutboxProcessingOptions {
    const maxAttempts = positiveIntegerFromEnv('OUTBOX_MAX_ATTEMPTS');
    const retryDelaySeconds = positiveIntegerFromEnv(
      'OUTBOX_RETRY_DELAY_SECONDS',
    );
    const leaseSeconds = positiveIntegerFromEnv('OUTBOX_LEASE_SECONDS');
    const handlerTimeoutMs = positiveIntegerFromEnv(
      'OUTBOX_HANDLER_TIMEOUT_MS',
    );
    const timing = resolveOutboxProcessingTiming({
      leaseSeconds,
      handlerTimeoutMs,
    });
    return {
      ...(maxAttempts === undefined ? {} : { maxAttempts }),
      ...(retryDelaySeconds === undefined ? {} : { retryDelaySeconds }),
      ...(leaseSeconds === undefined
        ? {}
        : { leaseSeconds: timing.leaseSeconds }),
      ...(handlerTimeoutMs === undefined
        ? {}
        : { handlerTimeoutMs: timing.handlerTimeoutMs }),
    };
  }
}

function positiveIntegerFromEnv(name: string): number | undefined {
  const raw = process.env[name];
  if (!raw?.trim()) return undefined;
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : undefined;
}
