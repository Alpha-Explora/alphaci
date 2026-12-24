import { Inject, Injectable, Logger } from '@nestjs/common';

import type { ProjectAuditPerson } from '@alphaci/api-contracts';

import {
  DEPLOYMENT_CAPABILITY_RESOLVER,
  type CapabilityResolverPort,
} from '#kernel/composition/capability-resolver.port.js';
import type {
  AuditExternalIngestPort,
  AuditLatestEventQueryPort,
  AuditQueryPort,
  ExternalAuditBatch,
  GithubActivitySyncState,
  ProjectAuditPage,
  ProjectAuditQuery,
  ProjectAuditScope,
  ProjectEventSince,
} from '#kernel/ports/audit.port';
import { formatAuditCursor } from '#kernel/rules/audit-cursor.rules';
import {
  AuditEventsRepository,
  type CreateAuditEventInput,
} from '../infrastructure/audit-events.repository';

const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 100;

function cursorAfter(
  event: { id: string; createdAt: string } | undefined,
): string | null {
  return event ? formatAuditCursor(event.createdAt, event.id) : null;
}

@Injectable()
export class AuditEventsService
  implements AuditExternalIngestPort, AuditLatestEventQueryPort, AuditQueryPort
{
  private readonly logger = new Logger(AuditEventsService.name);

  constructor(
    private readonly repository: AuditEventsRepository,
    @Inject(DEPLOYMENT_CAPABILITY_RESOLVER)
    private readonly capabilityResolver: CapabilityResolverPort,
  ) {}

  async record(input: CreateAuditEventInput): Promise<void> {
    if (!this.enabled()) {
      return;
    }
    await this.repository.create(input);
  }

  async recordAlwaysOn(input: CreateAuditEventInput): Promise<void> {
    await this.repository.create(input);
  }

  async recordBestEffort(input: CreateAuditEventInput): Promise<void> {
    try {
      await this.record(input);
    } catch (error) {
      this.logger.warn(
        `Audit event '${input.eventCode}' was not recorded: ${String(error)}`,
      );
    }
  }

  async listProjectEvents(query: ProjectAuditQuery): Promise<ProjectAuditPage> {
    if (!this.enabled()) {
      return { enabled: false, items: [], next: null };
    }
    const limit = Math.min(
      Math.max(Math.trunc(query.limit ?? DEFAULT_PAGE_SIZE), 1),
      MAX_PAGE_SIZE,
    );
    const rows = await this.repository.listForProject({
      ...query,
      deliveryProjectId: query.deliveryProjectId ?? null,
      limit: limit + 1,
      before: query.before ?? null,
    });
    const items = rows.slice(0, limit);
    return {
      enabled: true,
      items,
      next: rows.length > limit ? cursorAfter(items.at(-1)) : null,
    };
  }

  async listProjectActors(
    scope: ProjectAuditScope,
  ): Promise<ProjectAuditPerson[]> {
    return this.enabled() ? this.repository.listActors(scope) : [];
  }

  async findLatestProjectEventTimes(
    eventCode: string,
    lookups: readonly ProjectEventSince[],
  ): Promise<Map<string, string> | null> {
    if (!this.enabled()) {
      return null;
    }
    if (lookups.length === 0) {
      return new Map();
    }
    return this.repository.findLatestEventTimes(eventCode, lookups);
  }

  isRecording(): boolean {
    return this.enabled();
  }

  async findUnrecordedExternalIds(externalIds: string[]): Promise<Set<string>> {
    if (!this.enabled()) {
      return new Set();
    }
    const recorded = await this.repository.findRecordedExternalIds(externalIds);
    return new Set(externalIds.filter((id) => !recorded.has(id)));
  }

  async ingestExternalEvents(
    batch: ExternalAuditBatch,
  ): Promise<{ inserted: number }> {
    if (!this.enabled()) {
      return { inserted: 0 };
    }
    return { inserted: await this.repository.insertExternalBatch(batch) };
  }

  getGithubSyncState(
    repoFullName: string,
  ): Promise<GithubActivitySyncState | null> {
    return this.repository.findGithubSyncState(repoFullName);
  }

  saveGithubSyncState(
    repoFullName: string,
    state: GithubActivitySyncState,
  ): Promise<void> {
    return this.repository.saveGithubSyncState(repoFullName, state);
  }

  private enabled(): boolean {
    return this.capabilityResolver.deployment().has('platform.audit-events');
  }
}
