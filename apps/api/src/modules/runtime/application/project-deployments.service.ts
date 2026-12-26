import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import {
  DEPLOYMENT_CAPABILITY_RESOLVER,
  type CapabilityResolverPort,
} from '#kernel/composition/capability-resolver.port.js';
import type { AppConfig } from '#kernel/config/app.config';
import { DeploymentTargetsRepository } from '../infrastructure/repositories/deployment-targets.repository';
import type { DeploymentTargetSummary } from '../core/deployments.types';
import { EnvTokenEncryptionService } from '../application/encryption.service';
import {
  PROVIDER_CLIENT_REGISTRY,
  type ProviderClientRegistryPort,
} from './ports/provider-client-registry.port';
import { ProviderConnectionsRepository } from '../infrastructure/repositories/provider-connections.repository';
import {
  type DeploymentEnvironment,
  type DeploymentHistoryQuery,
  type DeploymentHistoryResponse,
  type DeploymentProjectReference,
  type DeploymentSuspension,
} from '#kernel/ports/deployment-runtime.port';
import { HOSTED_BRANCHES } from '#kernel/config/pipeline-branches';
import { LocalDeploymentHistoryProvider } from './local-deployment-history.provider';
import type { ProjectDeploymentHistoryItem } from './project-deployments.types';
import { DeploymentProviderRegistry } from '../core/deployment-provider.registry';
import type { DeploymentProvider } from '../core/deployment-provider.contract';
import type {
  ProviderDeployEvent,
  ProviderTargetStatusInput,
} from './ports/runtime-env-provider.client';
import { ShortTtlCoalescer } from './short-ttl-coalescer';
import { DeploymentHistorySourceRegistry } from '../core/deployment-history-source.registry';
import { renderEnvironmentNameOf } from '../core/deployment-target-settings';

const DEPLOY_HISTORY_SHARE_TTL_MS = 12_000;

interface TargetFetchOutcome {
  items: ProjectDeploymentHistoryItem[];
  attempted: boolean;
  failedProvider: string | null;
}

@Injectable()
export class ProjectDeploymentsService implements DeploymentHistoryQuery {
  private readonly logger = new Logger(ProjectDeploymentsService.name);
  private readonly deployHistoryReads = new ShortTtlCoalescer<
    ProviderDeployEvent[]
  >();
  private readonly suspensionReads =
    new ShortTtlCoalescer<DeploymentSuspension | null>();

  constructor(
    private readonly deploymentTargetsRepository: DeploymentTargetsRepository,
    private readonly provider: LocalDeploymentHistoryProvider,
    private readonly configService: ConfigService,
    @Inject(PROVIDER_CLIENT_REGISTRY)
    private readonly clientRegistry: ProviderClientRegistryPort,
    private readonly providerConnectionsRepository: ProviderConnectionsRepository,
    private readonly encryptionService: EnvTokenEncryptionService,
    private readonly providerRegistry: DeploymentProviderRegistry<DeploymentProvider>,
    @Inject(DEPLOYMENT_CAPABILITY_RESOLVER)
    private readonly capabilityResolver: CapabilityResolverPort,
    private readonly historySources: DeploymentHistorySourceRegistry,
  ) {}

  async listDeployments(
    project: DeploymentProjectReference,
  ): Promise<DeploymentHistoryResponse> {
    const { projectId, userId } = project;
    if (!this.enabled()) {
      return {
        enabled: false,
        mode: 'local_mock',
        liveProvidersEnabled: this.liveProvidersEnabled(),
        deployments: [],
        providerError: null,
      };
    }

    const targets =
      await this.deploymentTargetsRepository.listDeploymentTargets(projectId);
    const liveProvidersEnabled = this.liveProvidersEnabled();
    const live = await this.fetchLiveDeployments(targets, userId);
    const providerError = this.providerErrorMessage(live.failedProviders);

    if (live.attempted === 0) {
      return {
        enabled: true,
        mode: 'local_mock',
        liveProvidersEnabled,
        deployments: await this.provider.listDeployments(targets),
        providerError: null,
      };
    }

    if (live.items.length === 0 && live.failedProviders.size > 0) {
      return {
        enabled: true,
        mode: 'unavailable',
        liveProvidersEnabled,
        deployments: [],
        providerError,
      };
    }

    return {
      enabled: true,
      mode: 'live',
      liveProvidersEnabled,
      deployments: live.items,
      providerError,
    };
  }

  async listEnvironments(
    project: DeploymentProjectReference,
  ): Promise<DeploymentEnvironment[]> {
    if (!this.enabled()) {
      return [];
    }

    const targets =
      await this.deploymentTargetsRepository.listDeploymentTargets(
        project.projectId,
      );

    const bySlot = new Map<string, DeploymentTargetSummary[]>();
    for (const target of targets) {
      bySlot.set(target.slot, [...(bySlot.get(target.slot) ?? []), target]);
    }

    const environments: DeploymentEnvironment[] = [];
    for (const slotTargets of bySlot.values()) {
      for (const branch of HOSTED_BRANCHES) {
        const target =
          slotTargets.find((candidate) => candidate.branchName === branch) ??
          (slotTargets.length === 1 ? slotTargets[0] : undefined);
        if (!target) {
          continue;
        }

        const lane = branch === 'main' ? 'production' : 'preview';
        environments.push({
          targetId: target.id,
          targetName: target.providerProjectName,
          provider: target.provider,
          slot: target.slot,
          branch,
          environment: branch === 'main' ? 'production' : branch,
          url:
            this.providerRegistry
              .find(target.provider)
              ?.presentation?.publicUrl(
                { ...this.presentationTarget(target), branchName: branch },
                lane,
              ) ?? null,
          dashboardUrl: this.provider.dashboardUrl(target),
        });
      }
    }

    return environments;
  }

  async listSuspensions(
    project: DeploymentProjectReference,
  ): Promise<ReadonlyMap<string, DeploymentSuspension>> {
    const suspensions = new Map<string, DeploymentSuspension>();
    if (!this.enabled()) return suspensions;

    const targets =
      await this.deploymentTargetsRepository.listDeploymentTargets(
        project.projectId,
      );
    await Promise.all(
      targets.map(async (target) => {
        const suspension = await this.readSuspension(target, project.userId);
        if (suspension) suspensions.set(target.id, suspension);
      }),
    );
    return suspensions;
  }

  private async readSuspension(
    target: DeploymentTargetSummary,
    userId: string,
  ): Promise<DeploymentSuspension | null> {
    try {
      if (this.historySources.find(target.provider)) return null;
      const client = this.clientRegistry.getClient(target.provider);
      if (!client.getSuspension) return null;
      const input = await this.providerReadInput(target, userId);
      if (!input) return null;
      const getSuspension = client.getSuspension.bind(client);
      return await this.suspensionReads.run(
        this.shareKey(target),
        DEPLOY_HISTORY_SHARE_TTL_MS,
        () => getSuspension(input),
      );
    } catch (error) {
      this.logger.warn(
        `Suspension state unavailable for target ${target.id} on ${target.provider}: ${this.sanitizeError(error)}`,
      );
      return null;
    }
  }

  private async providerReadInput(
    target: DeploymentTargetSummary,
    userId: string,
  ): Promise<ProviderTargetStatusInput | null> {
    if (!target.providerProjectId?.trim()) return null;
    const token = await this.resolveProviderToken(target, userId);
    if (!token) return null;
    return {
      token,
      targetId: target.providerProjectId,
      ...this.providerOperationInput(target),
    };
  }

  private shareKey(target: DeploymentTargetSummary): string {
    return `${target.id}|${target.providerConnectionId ?? target.ownershipMode ?? 'default'}`;
  }

  private async fetchLiveDeployments(
    targets: DeploymentTargetSummary[],
    userId: string,
  ): Promise<{
    items: ProjectDeploymentHistoryItem[];
    attempted: number;
    failedProviders: Set<string>;
  }> {
    const items: ProjectDeploymentHistoryItem[] = [];
    const failedProviders = new Set<string>();
    let attempted = 0;

    for (const target of targets) {
      const outcome = await this.fetchTargetDeployments(target, userId);
      items.push(...outcome.items);
      if (outcome.attempted) attempted += 1;
      if (outcome.failedProvider) failedProviders.add(outcome.failedProvider);
    }

    items.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    return { items, attempted, failedProviders };
  }

  private providerErrorMessage(failedProviders: Set<string>): string | null {
    if (failedProviders.size === 0) {
      return null;
    }

    const names = [...failedProviders]
      .map((provider) => this.providerLabel(provider))
      .sort();
    const list =
      names.length === 1
        ? names[0]
        : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

    return `Could not reach ${list} to load deployment history. The list may be incomplete.`;
  }

  private providerLabel(provider: string): string {
    return (
      this.providerRegistry.find(provider)?.label ??
      provider
        .replace(/[-_]+/g, ' ')
        .replace(/^./, (first) => first.toUpperCase())
    );
  }

  private async fetchTargetDeployments(
    target: DeploymentTargetSummary,
    userId: string,
  ): Promise<TargetFetchOutcome> {
    const skipped: TargetFetchOutcome = {
      items: [],
      attempted: false,
      failedProvider: null,
    };

    try {
      const source = this.historySources.find(target.provider);
      if (source) {
        return {
          items: await source.read(target, userId),
          attempted: true,
          failedProvider: null,
        };
      }
      if (!target.providerProjectId?.trim()) return skipped;
      const client = this.clientRegistry.getClient(target.provider);
      if (!client.getDeployHistory) return skipped;
      const input = await this.providerReadInput(target, userId);
      if (!input) return skipped;
      const getDeployHistory = client.getDeployHistory.bind(client);
      const events = await this.deployHistoryReads.run(
        this.shareKey(target),
        DEPLOY_HISTORY_SHARE_TTL_MS,
        () => getDeployHistory(input),
      );
      const items = events.map((event) => ({
        id: event.id,
        targetId: target.id,
        targetName: target.providerProjectName,
        provider: target.provider,
        slot: target.slot,
        environment:
          event.environment ?? renderEnvironmentNameOf(target.providerMetadata),
        branch: event.commitRef ?? target.branchName,
        commitSha: event.commitSha,
        commitMessage: event.commitMessage,
        createdBy: event.createdBy,
        status: this.provider.normalizeStatus(event.status),
        createdAt: event.createdAt,
        startedAt: event.startedAt ?? null,
        readyAt: event.readyAt,
        trigger: event.trigger,
        deploymentUrl:
          event.deploymentUrl ??
          this.providerRegistry
            .find(target.provider)
            ?.presentation?.publicUrl(
              this.presentationTarget(target),
              event.environment === 'production' || target.branchName === 'main'
                ? 'production'
                : 'preview',
            ) ??
          null,
        pullRequestNumber: event.pullRequestNumber,
        inspectorUrl: event.inspectorUrl,
        dashboardUrl: this.provider.dashboardUrl(target),
        consoleUrl: this.provider.consoleUrl(target),
      }));

      return { items, attempted: true, failedProvider: null };
    } catch (error) {
      this.logger.warn(
        `Deploy history unavailable for target ${target.id} on ${target.provider}: ${this.sanitizeError(error)}`,
      );
      return { items: [], attempted: true, failedProvider: target.provider };
    }
  }

  private sanitizeError(error: unknown): string {
    const raw = error instanceof Error ? error.message : String(error);
    return raw.replace(/Bearer\s+\S+/gi, 'Bearer [redacted]').slice(0, 500);
  }

  private presentationTarget(target: DeploymentTargetSummary) {
    return {
      providerProjectId: target.providerProjectId,
      providerProjectName: target.providerProjectName,
      providerMetadata: target.providerMetadata,
      branchName: target.branchName,
    };
  }

  private providerOperationInput(
    target: DeploymentTargetSummary,
  ): Record<string, unknown> {
    const policy = this.providerRegistry.find(target.provider)?.policy;
    if (!policy) {
      return {};
    }
    const config = this.configService.getOrThrow<AppConfig>('app');
    return policy.resolveOperationInput({
      ownershipMode: target.ownershipMode,
      providerMetadata: target.providerMetadata,
      managedConfig: config.envProvisioning.flowciManaged,
    });
  }

  private async resolveProviderToken(
    target: DeploymentTargetSummary,
    userId: string,
  ): Promise<string | null> {
    if (target.ownershipMode === 'flowci_managed') {
      const config = this.configService.getOrThrow<AppConfig>('app');
      const managedConfig = config.envProvisioning.flowciManaged as unknown as
        Record<string, unknown> | undefined;
      const token = managedConfig?.[`${target.provider}Token`];
      return typeof token === 'string' && token.trim() ? token.trim() : null;
    }

    if (!target.providerConnectionId) {
      return null;
    }
    const connection =
      await this.providerConnectionsRepository.findActiveProviderConnection(
        target.providerConnectionId,
        userId,
      );
    if (!connection || connection.provider !== target.provider) {
      return null;
    }

    return this.encryptionService.decrypt(connection.encryptedToken);
  }

  private enabled(): boolean {
    return this.capabilityResolver
      .deployment()
      .has('runtime.deployment-history');
  }

  private liveProvidersEnabled(): boolean {
    const config = this.configService.getOrThrow<AppConfig>('app');
    return config.deploymentHistory?.liveProvidersEnabled ?? true;
  }
}
