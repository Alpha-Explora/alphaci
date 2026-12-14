import {
  type DeploymentLogLine,
  type DeploymentLogsQuery,
  type DeploymentLogsResponse,
  normalizeLogLevel,
} from '../core/deployment-logs.types';
import type { DeploymentLogsReader } from './deployment-logs-hub.service';
import type { DeploymentTargetSummary } from '../core/deployments.types';
import { NotFoundException } from '@nestjs/common';
import { ProviderRateLimitedError } from '../core/provider-rate-limited.error';
import type {
  DeploymentTargetSupport,
  DeploymentTargetDeps,
} from './deployment-target-support';

/**
 * A target's logs: read from the provider through the shared logs hub, or
 * mock lines when live providers are off.
 */
export class DeploymentTargetLogs {
  private readonly clientRegistry: DeploymentTargetDeps['clientRegistry'];
  private readonly deploymentTargetsRepository: DeploymentTargetDeps['deploymentTargetsRepository'];
  private readonly logger: DeploymentTargetDeps['logger'];
  private readonly logsHub: DeploymentTargetDeps['logsHub'];

  constructor(
    deps: DeploymentTargetDeps,
    private readonly support: DeploymentTargetSupport,
  ) {
    this.clientRegistry = deps.clientRegistry;
    this.deploymentTargetsRepository = deps.deploymentTargetsRepository;
    this.logger = deps.logger;
    this.logsHub = deps.logsHub;
  }

  async getDeploymentTargetLogs(
    projectId: string,
    targetId: string,
    userId: string,
    query?: DeploymentLogsQuery,
  ): Promise<DeploymentLogsResponse> {
    const reader = await this.openLogsReader(projectId, targetId, userId);

    try {
      return await this.logsHub.read(reader, query ?? {});
    } catch (err) {
      if (err instanceof ProviderRateLimitedError) {
        // A plain read has no stream to keep alive, so a 429 is reported like
        // any other provider failure - with our own sentence, never the
        // provider's raw response body.
        return {
          source: 'unavailable',
          reason: err.message,
          logs: [],
          hasMore: false,
          next: null,
          filters: reader.filters,
        };
      }
      throw err;
    }
  }

  /**
   * Resolves and access-checks a target ONCE and hands back a reader for its
   * logs. The log stream opens one per subscriber (so every viewer is
   * authorised) but polls through the shared hub, which is why the reader also
   * names the provider rate-limit bucket: a connection id (or the managed
   * credential), never the token itself.
   */
  async openLogsReader(
    projectId: string,
    targetId: string,
    userId: string,
  ): Promise<DeploymentLogsReader> {
    const target =
      await this.deploymentTargetsRepository.findDeploymentTargetForUser(
        targetId,
        userId,
      );
    if (!target || target.projectId !== projectId) {
      throw new NotFoundException('Deployment target not found');
    }

    const bucketKey =
      target.ownershipMode === 'flowci_managed'
        ? `${target.provider}:managed`
        : `${target.provider}:connection:${target.providerConnectionId ?? target.id}`;

    return {
      provider: target.provider,
      filters: this.support.supportedLogFilters(target.provider),
      bucketKey,
      targetKey: `${bucketKey}:target:${target.id}`,
      read: (query) => this.readTargetLogs(target, userId, query),
    };
  }

  private async readTargetLogs(
    target: DeploymentTargetSummary,
    userId: string,
    query: DeploymentLogsQuery,
  ): Promise<DeploymentLogsResponse> {
    const filters = this.support.supportedLogFilters(target.provider);

    // Local-mock mode is a platform-wide switch, not a per-request fallback:
    // a live provider failure below reports 'unavailable' with no lines
    // instead of quietly substituting sample data � see resolveMockLogs's
    // callers for why that distinction matters to the caller.
    if (!this.support.liveProvidersEnabled()) {
      return {
        source: 'simulated',
        logs: this.getMockLogs(target),
        hasMore: false,
        next: null,
        filters,
      };
    }

    const client = this.clientRegistry.getClient(target.provider);
    if (!client.queryLogs) {
      return {
        source: 'unavailable',
        reason: `Live log fetching is not supported for ${target.provider}.`,
        logs: [],
        hasMore: false,
        next: null,
        filters,
      };
    }

    try {
      const { token } = await this.support.resolveProviderToken(
        target.provider,
        userId,
        {
          ownershipMode: target.ownershipMode,
          ...(target.providerConnectionId
            ? { providerConnectionId: target.providerConnectionId }
            : {}),
        },
      );
      const page = await client.queryLogs({
        token,
        targetId: target.providerProjectId,
        ...query,
        ...this.support.providerOperationInput(target),
      });
      // An empty page here is a legitimate live result (a quiet deployment
      // with no recent log lines) � queryLogs() throws instead of returning
      // one for cases that aren't actually "live", like a missing Render
      // owner ID, so reaching this point at all means the fetch succeeded.
      return {
        source: 'live',
        logs: page.logs,
        hasMore: page.hasMore,
        next: page.next,
        filters,
      };
    } catch (err) {
      // Not "unavailable": the caller must be able to tell a rate limit (wait,
      // then carry on) from a failure, and the hub owns the cooldown.
      if (err instanceof ProviderRateLimitedError) {
        throw err;
      }
      this.logger.warn(
        `Failed to retrieve ${target.provider} logs: ${(err as Error).message}`,
      );
      return {
        source: 'unavailable',
        reason: (err as Error).message,
        logs: [],
        hasMore: false,
        next: null,
        filters,
      };
    }
  }

  private getMockLogs(target: DeploymentTargetSummary): DeploymentLogLine[] {
    const providerLogs = this.support
      .providerPolicy(target.provider)
      ?.resolveMockLogs?.({
        providerProjectName: target.providerProjectName || null,
        now: new Date(),
      });
    const entries = providerLogs
      ? [...providerLogs]
      : [
          {
            timestamp: new Date().toISOString(),
            message: `Live logs are not available for ${target.provider}.`,
            level: 'info',
          },
        ];

    // Mock fixtures use the old flat {timestamp, message, level} shape (and
    // Render's own fixture even uses 'system' as a level, which predates the
    // fixed vocabulary) — wrap them into the real response line shape rather
    // than changing every resolveMockLogs implementation.
    return entries.map((entry, index) => ({
      id: `mock-${index}-${entry.timestamp}`,
      timestamp: entry.timestamp,
      message: entry.message,
      level: normalizeLogLevel(entry.level),
      type: null,
      instance: null,
      labels: {},
    }));
  }
}
