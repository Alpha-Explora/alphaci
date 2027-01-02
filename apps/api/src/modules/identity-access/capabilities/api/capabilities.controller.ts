import { Controller, Get, Inject } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { CapabilitiesResponse } from '@alphaci/api-contracts';
import type { AppConfig } from '#kernel/config/app.config';
import {
  CLIENT_POLICY_SOURCE,
  type ClientPolicySource,
} from '#kernel/composition/client-policy.port';
import {
  CAPABILITY_RESOLVER,
  type CapabilityResolverPort,
} from '#kernel/composition/capability-resolver.port';
import type {
  CapabilityKey,
  Edition,
} from '#kernel/composition/capability-types';
import {
  DEPLOYMENT_PROVIDER_CATALOG,
  type DeploymentProviderCatalogPort,
} from '#kernel/ports/deployment-provider-catalog.port';
import { resolveLiveAdapterStatus } from './live-adapter-status';

@Controller('capabilities')
export class CapabilitiesController {
  constructor(
    private readonly configService: ConfigService,
    @Inject(CAPABILITY_RESOLVER)
    private readonly capabilityResolver: CapabilityResolverPort,
    @Inject(DEPLOYMENT_PROVIDER_CATALOG)
    private readonly providerCatalog: DeploymentProviderCatalogPort,
    @Inject(CLIENT_POLICY_SOURCE)
    private readonly clientPolicySource: ClientPolicySource,
  ) {}

  @Get()
  getCapabilities(): CapabilitiesResponse<CapabilityKey, Edition> {
    const config = this.configService.getOrThrow<AppConfig>('app');
    const capabilityKeys = this.capabilityResolver.deployment();
    const has = (key: CapabilityKey): boolean => capabilityKeys.has(key);
    const optionsOf = (
      key: CapabilityKey,
    ): { options?: Readonly<Record<string, string>> } => {
      const values = config.composition.options[key];
      return has(key) && values !== undefined ? { options: { ...values } } : {};
    };
    const clientPolicy = this.clientPolicySource.deployment();
    const clientCompositionEnabled =
      has('runtime.client-composition') && clientPolicy !== null;
    const enabled = has('runtime.env-provisioning');
    const liveAdaptersImplemented = resolveLiveAdapterStatus().implemented;
    const registeredProviders = this.providerCatalog.list();
    const registeredProviderIds = new Set(
      registeredProviders.map((provider) => provider.id),
    );
    const providers = registeredProviders
      .filter(
        (provider) =>
          provider.envProvisioning &&
          provider.enabled &&
          (provider.id !== 'onprem-compose' ||
            has('runtime.managed-host-delivery')) &&
          registeredProviderIds.has(provider.id),
      )
      .map((provider) => provider.id);
    const previewProviders = registeredProviders
      .filter((provider) => provider.previewDeployments)
      .map((provider) => provider.id);

    return {
      edition: config.composition.edition,
      capabilityKeys: [...capabilityKeys],
      clientComposition: {
        ...optionsOf('runtime.client-composition'),
        enabled: clientCompositionEnabled,
        clientId: clientCompositionEnabled
          ? (clientPolicy?.clientId ?? null)
          : null,
        displayName: clientCompositionEnabled
          ? (clientPolicy?.displayName ?? null)
          : null,
        edition: clientCompositionEnabled
          ? (clientPolicy?.edition ?? null)
          : null,
        disabledCapabilities: clientCompositionEnabled
          ? [...(clientPolicy?.disabledCapabilities ?? [])]
          : [],
      },
      envProvisioning: {
        ...optionsOf('runtime.env-provisioning'),
        enabled,
        providers: enabled ? providers : [],
        environments: enabled ? ['test', 'uat', 'production'] : [],
        modes: enabled ? [config.envProvisioning.ownershipMode] : [],
      },
      managedHostDelivery: { enabled: has('runtime.managed-host-delivery') },
      releaseGovernance: { enabled: has('projects.release-governance') },
      projectSyncSnapshots: {
        ...optionsOf('projects.sync-snapshots'),
        enabled: has('projects.sync-snapshots'),
        liveGithubEnabled:
          liveAdaptersImplemented &&
          has('projects.sync-snapshots') &&
          config.projectSyncSnapshots.liveGithubEnabled,
        liveProvidersEnabled:
          liveAdaptersImplemented &&
          has('projects.sync-snapshots') &&
          config.projectSyncSnapshots.liveProvidersEnabled,
        mode: 'local_snapshot' as const,
      },
      workflowSettingsPreview: {
        ...optionsOf('projects.workflow-settings-preview'),
        enabled: has('projects.workflow-settings-preview'),
      },
      workflowUpdatePr: {
        ...optionsOf('projects.workflow-update-pr'),
        enabled: has('projects.workflow-update-pr'),
      },
      mobileBuilds: {
        ...optionsOf('projects.mobile-builds'),
        enabled: has('projects.mobile-builds'),
      },
      githubOrganizations: {
        ...optionsOf('identity.github-organizations'),
        enabled: has('identity.github-organizations'),
      },
      instanceOverview: {
        ...optionsOf('platform.instances'),
        enabled: has('platform.instances'),
      },
      qaChecklists: {
        ...optionsOf('projects.qa-checklists'),
        enabled: has('projects.qa-checklists'),
      },
      projectTargetManagement: {
        ...optionsOf('projects.target-management'),
        enabled: has('projects.target-management'),
      },
      ciRunTracking: {
        ...optionsOf('pipelines.ci-run-tracking'),
        enabled: has('pipelines.ci-run-tracking'),
        liveGithubEnabled:
          has('pipelines.ci-run-tracking') &&
          liveAdaptersImplemented &&
          config.ciRunTracking.liveGithubEnabled,
        mode: 'local_mock' as const,
      },
      deploymentHistory: {
        ...optionsOf('runtime.deployment-history'),
        enabled: has('runtime.deployment-history'),
        liveProvidersEnabled:
          has('runtime.deployment-history') &&
          liveAdaptersImplemented &&
          config.deploymentHistory.liveProvidersEnabled,
        mode: 'local_mock' as const,
      },
      previewDeployments: {
        ...optionsOf('runtime.preview-deployments'),
        enabled: has('runtime.preview-deployments'),
        providers: previewProviders,
      },
      driftDetection: {
        ...optionsOf('runtime.drift-detection'),
        enabled: has('runtime.drift-detection'),
        liveProviderChecksEnabled:
          has('runtime.drift-detection') &&
          liveAdaptersImplemented &&
          config.driftLiveChecks.enabled,
        mode: 'local_snapshot' as const,
      },
      driftRepair: {
        ...optionsOf('runtime.drift-repair'),
        enabled: has('runtime.drift-repair'),
        liveRepairEnabled:
          has('runtime.drift-repair') &&
          liveAdaptersImplemented &&
          config.driftRepair.liveRepairEnabled,
        mode: 'local_safe' as const,
      },
      usageQuotas: {
        ...optionsOf('billing.usage-quotas'),
        enabled: has('billing.usage-quotas'),
      },
      workspaces: {
        ...optionsOf('identity.workspaces'),
        enabled: has('identity.workspaces'),
      },
      auditEvents: {
        ...optionsOf('platform.audit-events'),
        enabled: has('platform.audit-events'),
      },
      notifications: {
        ...optionsOf('platform.notifications'),
        enabled: has('platform.notifications'),
      },
      hierarchy: {
        ...optionsOf('identity.hierarchy'),
        enabled: has('identity.hierarchy'),
        githubSyncMode: config.hierarchy.githubSyncMode,
      },
    };
  }
}
