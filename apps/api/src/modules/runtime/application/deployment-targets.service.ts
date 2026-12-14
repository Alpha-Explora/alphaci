import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import {
  APP_ROLE_LOOKUP,
  type AppRoleLookup,
} from '#kernel/ports/app-role.port';
import {
  DEPLOYMENT_CAPABILITY_RESOLVER,
  type CapabilityResolverPort,
} from '#kernel/composition/capability-resolver.port.js';
import { AuditEventPublisher } from '#kernel/events/platform-event-publisher.js';
import { NotificationEventPublisher } from '#kernel/events/platform-event-publisher.js';
import {
  USAGE_QUOTA,
  type UsageQuotaPort,
} from '#kernel/ports/usage-quota.port';
import { DeploymentTargetsRepository } from '../infrastructure/repositories/deployment-targets.repository';
import { DeploymentStrategyResolver } from '../domain/deployment-strategy.resolver';
import { EnvTokenEncryptionService } from './encryption.service';
import {
  PROVIDER_CLIENT_REGISTRY,
  type ProviderClientRegistryPort,
} from './ports/provider-client-registry.port';
import { ProviderConnectionsRepository } from '../infrastructure/repositories/provider-connections.repository';
import {
  DEPLOYMENT_PROJECT_REFERENCE_LOOKUP,
  type DeploymentProjectReferenceLookup,
  type DeploymentProviderResourcesTeardown,
} from '../core/deployment-provisioning.contract';
import { type EnvironmentDeploymentTargetResolver } from '#kernel/ports/deployment-runtime.port';
import {
  GITHUB_ACTIONS_SECRETS,
  type GithubActionsSecretsPort,
} from './ports/github-actions-secrets.port';
import { DeploymentProviderRegistry } from '../core/deployment-provider.registry';
import type { DeploymentProvider } from '../core/deployment-provider.contract';
import {
  PROVIDER_CI_SECRETS_INSTALLER_REGISTRY,
  type ProviderCiSecretsInstallerRegistryPort,
} from './ports/provider-ci-secrets-installer.port';
import {
  ONPREM_ASSIGNMENT,
  type OnpremAssignmentPort,
} from '#kernel/ports/onprem-assignment.port';
import { DeploymentLogsHubService } from './deployment-logs-hub.service';
import { DeploymentTargetActions } from './deployment-target-actions';
import { DeploymentTargetLogs } from './deployment-target-logs';
import { DeploymentTargetOperations } from './deployment-target-operations';
import { DeploymentTargetProvisioning } from './deployment-target-provisioning';
import { DeploymentTargetReads } from './deployment-target-reads';
import {
  DeploymentTargetSupport,
  type DeploymentTargetDeps,
} from './deployment-target-support';

@Injectable()
export class DeploymentTargetsService
  implements
    DeploymentProviderResourcesTeardown,
    EnvironmentDeploymentTargetResolver
{
  private readonly support: DeploymentTargetSupport;
  private readonly reads: DeploymentTargetReads;
  private readonly provisioning: DeploymentTargetProvisioning;
  private readonly operations: DeploymentTargetOperations;
  private readonly actions: DeploymentTargetActions;
  private readonly logs: DeploymentTargetLogs;

  constructor(
    @Inject(DEPLOYMENT_PROJECT_REFERENCE_LOOKUP)
    projectReferenceLookup: DeploymentProjectReferenceLookup,
    deploymentTargetsRepository: DeploymentTargetsRepository,
    providerConnectionsRepository: ProviderConnectionsRepository,
    encryptionService: EnvTokenEncryptionService,
    @Inject(PROVIDER_CLIENT_REGISTRY)
    clientRegistry: ProviderClientRegistryPort,
    configService: ConfigService,
    deploymentStrategyResolver: DeploymentStrategyResolver,
    @Inject(USAGE_QUOTA)
    usageQuotaService: UsageQuotaPort,
    auditEventsService: AuditEventPublisher,
    notificationEventsService: NotificationEventPublisher,
    providerRegistry: DeploymentProviderRegistry<DeploymentProvider>,
    @Inject(DEPLOYMENT_CAPABILITY_RESOLVER)
    capabilityResolver: CapabilityResolverPort,
    @Inject(PROVIDER_CI_SECRETS_INSTALLER_REGISTRY)
    ciSecretsInstallers: ProviderCiSecretsInstallerRegistryPort,
    @Inject(APP_ROLE_LOOKUP)
    appRoleLookup: AppRoleLookup,
    /** Shared log reads + the per-credential 429 cooldown. */
    logsHub: DeploymentLogsHubService,
    @Inject(GITHUB_ACTIONS_SECRETS)
    githubActions: GithubActionsSecretsPort,
    @Inject(ONPREM_ASSIGNMENT)
    onpremAssignment: OnpremAssignmentPort,
  ) {
    const deps: DeploymentTargetDeps = {
      projectReferenceLookup,
      deploymentTargetsRepository,
      providerConnectionsRepository,
      encryptionService,
      clientRegistry,
      configService,
      deploymentStrategyResolver,
      usageQuotaService,
      auditEventsService,
      notificationEventsService,
      providerRegistry,
      capabilityResolver,
      ciSecretsInstallers,
      appRoleLookup,
      logsHub,
      githubActions,
      onpremAssignment,
      logger: new Logger(DeploymentTargetsService.name),
    };
    this.support = new DeploymentTargetSupport(deps);
    this.reads = new DeploymentTargetReads(deps, this.support);
    this.provisioning = new DeploymentTargetProvisioning(deps, this.support);
    this.operations = new DeploymentTargetOperations(deps, this.support);
    this.actions = new DeploymentTargetActions(deps, this.support);
    this.logs = new DeploymentTargetLogs(deps, this.support);
  }

  /*
   * Each operation delegates to the collaborator that holds its code and
   * documentation: reads, provisioning, operations (update, sync, detach),
   * actions (secrets, rollback) and logs, over the shared support.
   */

  recordTargetProvisioningFailure(
    ...args: Parameters<
      DeploymentTargetSupport['recordTargetProvisioningFailure']
    >
  ): ReturnType<DeploymentTargetSupport['recordTargetProvisioningFailure']> {
    return this.support.recordTargetProvisioningFailure(...args);
  }

  providerContextForTarget(
    ...args: Parameters<DeploymentTargetSupport['providerContextForTarget']>
  ): ReturnType<DeploymentTargetSupport['providerContextForTarget']> {
    return this.support.providerContextForTarget(...args);
  }

  listDeploymentTargets(
    ...args: Parameters<DeploymentTargetReads['listDeploymentTargets']>
  ): ReturnType<DeploymentTargetReads['listDeploymentTargets']> {
    return this.reads.listDeploymentTargets(...args);
  }

  getEnvironmentTarget(
    ...args: Parameters<DeploymentTargetReads['getEnvironmentTarget']>
  ): ReturnType<DeploymentTargetReads['getEnvironmentTarget']> {
    return this.reads.getEnvironmentTarget(...args);
  }

  resolve(
    ...args: Parameters<DeploymentTargetReads['resolve']>
  ): ReturnType<DeploymentTargetReads['resolve']> {
    return this.reads.resolve(...args);
  }

  createDeploymentTarget(
    ...args: Parameters<DeploymentTargetProvisioning['createDeploymentTarget']>
  ): ReturnType<DeploymentTargetProvisioning['createDeploymentTarget']> {
    return this.provisioning.createDeploymentTarget(...args);
  }

  attachEnvironment(
    ...args: Parameters<DeploymentTargetProvisioning['attachEnvironment']>
  ): ReturnType<DeploymentTargetProvisioning['attachEnvironment']> {
    return this.provisioning.attachEnvironment(...args);
  }

  updateProviderMetadata(
    ...args: Parameters<DeploymentTargetOperations['updateProviderMetadata']>
  ): ReturnType<DeploymentTargetOperations['updateProviderMetadata']> {
    return this.operations.updateProviderMetadata(...args);
  }

  updateDeploymentTargetMetadata(
    ...args: Parameters<
      DeploymentTargetOperations['updateDeploymentTargetMetadata']
    >
  ): ReturnType<DeploymentTargetOperations['updateDeploymentTargetMetadata']> {
    return this.operations.updateDeploymentTargetMetadata(...args);
  }

  syncDeploymentTarget(
    ...args: Parameters<DeploymentTargetOperations['syncDeploymentTarget']>
  ): ReturnType<DeploymentTargetOperations['syncDeploymentTarget']> {
    return this.operations.syncDeploymentTarget(...args);
  }

  detachDeploymentTarget(
    ...args: Parameters<DeploymentTargetOperations['detachDeploymentTarget']>
  ): ReturnType<DeploymentTargetOperations['detachDeploymentTarget']> {
    return this.operations.detachDeploymentTarget(...args);
  }

  deleteProviderResourcesForProject(
    ...args: Parameters<
      DeploymentTargetOperations['deleteProviderResourcesForProject']
    >
  ): ReturnType<
    DeploymentTargetOperations['deleteProviderResourcesForProject']
  > {
    return this.operations.deleteProviderResourcesForProject(...args);
  }

  getDeploymentTargetActions(
    ...args: Parameters<DeploymentTargetActions['getDeploymentTargetActions']>
  ): ReturnType<DeploymentTargetActions['getDeploymentTargetActions']> {
    return this.actions.getDeploymentTargetActions(...args);
  }

  reinstallDeploymentSecrets(
    ...args: Parameters<DeploymentTargetActions['reinstallDeploymentSecrets']>
  ): ReturnType<DeploymentTargetActions['reinstallDeploymentSecrets']> {
    return this.actions.reinstallDeploymentSecrets(...args);
  }

  environmentSlugFor(
    ...args: Parameters<DeploymentTargetActions['environmentSlugFor']>
  ): ReturnType<DeploymentTargetActions['environmentSlugFor']> {
    return this.actions.environmentSlugFor(...args);
  }

  rollbackDeploymentTarget(
    ...args: Parameters<DeploymentTargetActions['rollbackDeploymentTarget']>
  ): ReturnType<DeploymentTargetActions['rollbackDeploymentTarget']> {
    return this.actions.rollbackDeploymentTarget(...args);
  }

  resumeDeploymentTargetDeploys(
    ...args: Parameters<
      DeploymentTargetActions['resumeDeploymentTargetDeploys']
    >
  ): ReturnType<DeploymentTargetActions['resumeDeploymentTargetDeploys']> {
    return this.actions.resumeDeploymentTargetDeploys(...args);
  }

  getDeploymentTargetLogs(
    ...args: Parameters<DeploymentTargetLogs['getDeploymentTargetLogs']>
  ): ReturnType<DeploymentTargetLogs['getDeploymentTargetLogs']> {
    return this.logs.getDeploymentTargetLogs(...args);
  }

  openLogsReader(
    ...args: Parameters<DeploymentTargetLogs['openLogsReader']>
  ): ReturnType<DeploymentTargetLogs['openLogsReader']> {
    return this.logs.openLogsReader(...args);
  }
}
