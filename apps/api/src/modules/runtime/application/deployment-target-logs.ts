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
        return {
          source: 'unavailable',
          reason: err.message,
          rateLimited: true,
          retryAfterMs: err.retryAfterMs,
          logs: [],
          hasMore: false,
          next: null,
          filters: reader.filters,
        };
      }
      throw err;
    }
  }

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
      return {
        source: 'live',
        logs: page.logs,
        hasMore: page.hasMore,
        next: page.next,
        ...(page.lookbackDays ? { lookbackDays: page.lookbackDays } : {}),
        filters,
      };
    } catch (err) {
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
