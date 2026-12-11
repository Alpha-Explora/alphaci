import type { AppConfig } from '#kernel/config/app.config';
import type { AppRoleLookup } from '#kernel/ports/app-role.port';
import type {
  AuditEventPublisher,
  NotificationEventPublisher,
} from '#kernel/events/platform-event-publisher.js';
import type { Logger } from '@nestjs/common';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { CapabilityResolverPort } from '#kernel/composition/capability-resolver.port.js';
import type { ConfigService } from '@nestjs/config';
import type { DeploymentLogsHubService } from './deployment-logs-hub.service';
import type {
  DeploymentProjectReference,
  DeploymentProjectReferenceLookup,
} from '../core/deployment-provisioning.contract';
import type { DeploymentProvider } from '../core/deployment-provider.contract';
import type { DeploymentProviderPolicy } from '../domain/deployment-provider.policy';
import type { DeploymentProviderRegistry } from '../core/deployment-provider.registry';
import type { DeploymentStrategyResolver } from '../domain/deployment-strategy.resolver';
import type {
  DeploymentTargetSummary,
  EnvProvider,
  EnvTargetSlot,
  RenderEnvironmentName,
} from '../core/deployments.types';
import type { DeploymentTargetsRepository } from '../infrastructure/repositories/deployment-targets.repository';
import type { EnvTokenEncryptionService } from './encryption.service';
import type { GithubActionsSecretsPort } from './ports/github-actions-secrets.port';
import type { LogFilterKey } from '../core/deployment-logs.types';
import type { OnpremAssignmentPort } from '#kernel/ports/onprem-assignment.port';
import type { ProviderCiSecretsInstallerRegistryPort } from './ports/provider-ci-secrets-installer.port';
import type { ProviderClientRegistryPort } from './ports/provider-client-registry.port';
import type { ProviderConnectionsRepository } from '../infrastructure/repositories/provider-connections.repository';
import type { UsageQuotaPort } from '#kernel/ports/usage-quota.port';
import { canManageHosting } from '#kernel/rules/persona-access.rules';
import { forbidden } from '#kernel/http/coded-errors';

/** What DeploymentTargetsService injects, shared with its collaborators. */
export interface DeploymentTargetDeps {
  readonly projectReferenceLookup: DeploymentProjectReferenceLookup;
  readonly deploymentTargetsRepository: DeploymentTargetsRepository;
  readonly providerConnectionsRepository: ProviderConnectionsRepository;
  readonly encryptionService: EnvTokenEncryptionService;
  readonly clientRegistry: ProviderClientRegistryPort;
  readonly configService: ConfigService;
  readonly deploymentStrategyResolver: DeploymentStrategyResolver;
  readonly usageQuotaService: UsageQuotaPort;
  readonly auditEventsService: AuditEventPublisher;
  readonly notificationEventsService: NotificationEventPublisher;
  readonly providerRegistry: DeploymentProviderRegistry<DeploymentProvider>;
  readonly capabilityResolver: CapabilityResolverPort;
  readonly ciSecretsInstallers: ProviderCiSecretsInstallerRegistryPort;
  readonly appRoleLookup: AppRoleLookup;
  readonly logsHub: DeploymentLogsHubService;
  readonly githubActions: GithubActionsSecretsPort;
  readonly onpremAssignment: OnpremAssignmentPort;
  readonly logger: Logger;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * What every deployment-target operation shares: finding the project and the
 * target, access checks, audit events, provider tokens and policy, and the
 * provider links shown with a target.
 */
export class DeploymentTargetSupport {
  private readonly appRoleLookup: DeploymentTargetDeps['appRoleLookup'];
  private readonly auditEventsService: DeploymentTargetDeps['auditEventsService'];
  private readonly capabilityResolver: DeploymentTargetDeps['capabilityResolver'];
  private readonly configService: DeploymentTargetDeps['configService'];
  private readonly deploymentTargetsRepository: DeploymentTargetDeps['deploymentTargetsRepository'];
  private readonly encryptionService: DeploymentTargetDeps['encryptionService'];
  private readonly logger: DeploymentTargetDeps['logger'];
  private readonly notificationEventsService: DeploymentTargetDeps['notificationEventsService'];
  private readonly onpremAssignment: DeploymentTargetDeps['onpremAssignment'];
  private readonly projectReferenceLookup: DeploymentTargetDeps['projectReferenceLookup'];
  private readonly providerConnectionsRepository: DeploymentTargetDeps['providerConnectionsRepository'];
  private readonly providerRegistry: DeploymentTargetDeps['providerRegistry'];

  constructor(deps: DeploymentTargetDeps) {
    this.appRoleLookup = deps.appRoleLookup;
    this.auditEventsService = deps.auditEventsService;
    this.capabilityResolver = deps.capabilityResolver;
    this.configService = deps.configService;
    this.deploymentTargetsRepository = deps.deploymentTargetsRepository;
    this.encryptionService = deps.encryptionService;
    this.logger = deps.logger;
    this.notificationEventsService = deps.notificationEventsService;
    this.onpremAssignment = deps.onpremAssignment;
    this.projectReferenceLookup = deps.projectReferenceLookup;
    this.providerConnectionsRepository = deps.providerConnectionsRepository;
    this.providerRegistry = deps.providerRegistry;
  }

  /**
   * An on-prem target is reached at its environment's address, which the
   * machine reports for a tunnel; other providers derive it from their presentation.
   */
  async targetPublicUrl(
    target: DeploymentTargetSummary,
  ): Promise<string | null> {
    if (!target.environmentId || !this.deliveredByHost(target.provider))
      return this.providerPublicUrl(target);
    return (
      (await this.onpremAssignment.publicAddress(
        target.projectId,
        target.environmentId,
        target.slot,
      )) ?? null
    );
  }

  requireEnvironmentId(environmentId: unknown): string {
    if (
      typeof environmentId !== 'string' ||
      !UUID_PATTERN.test(environmentId)
    ) {
      throw new BadRequestException('environmentId must be a UUID');
    }
    return environmentId;
  }

  async getProjectOrThrow(
    projectId: string,
    userId: string,
  ): Promise<DeploymentProjectReference> {
    const project = await this.projectReferenceLookup.findProjectReference(
      projectId,
      userId,
    );
    if (!project) {
      throw new NotFoundException('Project not found');
    }

    return project;
  }

  /**
   * Visibility first (404 for a project this user cannot see), then the
   * global app_role allow-list (canManageHosting: admin | member; 403
   * HOSTING_LEAD_ONLY, a legacy code kept so the deployed frontend still maps
   * it). The stored workspace role is not consulted: no membership row must
   * never mean "allowed". A role that cannot be resolved is refused (fail
   * closed).
   */
  async assertProjectLifecycleAccess(
    projectId: string,
    userId: string,
  ): Promise<DeploymentProjectReference> {
    const project = await this.getProjectOrThrow(projectId, userId);
    const role = await this.appRoleLookup.findAppRole(userId);
    if (!canManageHosting(role)) {
      throw forbidden(
        'HOSTING_LEAD_ONLY',
        'Only Developers and admins can change hosting.',
      );
    }
    return project;
  }

  truncateErrorMessage(error: unknown, maxLength = 300): string {
    const message = error instanceof Error ? error.message : String(error);
    return message.length > maxLength
      ? `${message.slice(0, maxLength)}...`
      : message;
  }

  tokenResolutionInputFor(target: DeploymentTargetSummary): {
    ownershipMode: string;
    providerConnectionId?: string;
  } {
    return {
      ownershipMode: target.ownershipMode,
      ...(target.providerConnectionId
        ? { providerConnectionId: target.providerConnectionId }
        : {}),
    };
  }

  async recordTargetEvent(input: {
    userId: string;
    projectId: string;
    eventCode: string;
    title: string;
    body: string;
    metadata: Record<string, unknown>;
  }): Promise<void> {
    await this.auditEventsService.recordProjectEvent({
      actorUserId: input.userId,
      projectId: input.projectId,
      eventCode: input.eventCode,
      message: input.title,
      metadata: input.metadata,
    });
    try {
      await this.notificationEventsService.record({
        userId: input.userId,
        projectId: input.projectId,
        eventCode: input.eventCode,
        title: input.title,
        body: input.body,
      });
    } catch (error) {
      // A notification failure must never surface as a failure of the
      // mutation that already committed (e.g. detach already deleted the
      // row) — mirrors AuditEventPublisher.recordProjectEvent's
      // self-protecting try/catch, which notificationEventsService.record()
      // itself does not have.
      this.logger.warn(
        `Notification event '${input.eventCode}' was not recorded: ${String(error)}`,
      );
    }
  }

  /**
   * Records a target that could NOT be provisioned, on the same channel the
   * successful one uses.
   *
   * Provisioning a target that fails leaves nothing behind: the row is never
   * written, so the database shows no trace, and the only evidence is a
   * `logger.warn` on a server nobody is watching. A React project reached
   * production that way - three Vercel deploy jobs committed to its
   * repository, zero deployment targets stored, a green "project created", and
   * the deploy failing days later in another repository with an error naming
   * none of it. Working out why took reading the provisioning source; it
   * should have taken one query.
   *
   * An event rather than a `failed` row on purpose. Other code reads the
   * targets table to decide what a pipeline deploys to, and a row that looks
   * like a target but is not one would be a worse bug than the silence it
   * replaces.
   */
  async recordTargetProvisioningFailure(input: {
    userId: string;
    projectId: string;
    provider: string;
    slot: string;
    reason: string;
  }): Promise<void> {
    await this.recordTargetEvent({
      userId: input.userId,
      projectId: input.projectId,
      eventCode: 'deployment_target_failed',
      title: 'Deployment target could not be provisioned',
      // "Could not be provisioned", not "was not created": the provider
      // project is created before its variables and secrets are written, so a
      // failure after that point leaves one behind. Saying it was never
      // created sent people looking for a project that was sitting in the
      // provider account the whole time.
      body:
        `${input.provider} (${input.slot}) could not be provisioned: ${input.reason}. ` +
        `Any project already created at the provider is left in place. ` +
        `The pipeline still contains deploy jobs for it, and they will run ` +
        `with nothing to deploy to.`,
      metadata: {
        provider: input.provider,
        slot: input.slot,
        reason: input.reason,
      },
    });
  }

  async getOwnedTargetOrThrow(
    projectId: string,
    targetId: string,
    userId: string,
  ): Promise<DeploymentTargetSummary> {
    await this.getProjectOrThrow(projectId, userId);
    const target =
      await this.deploymentTargetsRepository.findDeploymentTargetForUser(
        targetId,
        userId,
      );
    if (!target || target.projectId !== projectId) {
      throw new NotFoundException('Deployment target not found');
    }

    return target;
  }

  projectTargetManagementEnabled(): boolean {
    return this.capabilityResolver
      .deployment()
      .has('projects.target-management');
  }

  requireTargetSlot(value: unknown): EnvTargetSlot {
    if (value === 'backend' || value === 'frontend' || value === 'standalone') {
      return value;
    }

    throw new BadRequestException(
      'slot must be backend, frontend, or standalone',
    );
  }

  requireRenderEnvironment(value: unknown): RenderEnvironmentName {
    if (value === 'test' || value === 'uat' || value === 'production') {
      return value;
    }

    throw new BadRequestException(
      'renderEnvironmentName must be test, uat, or production',
    );
  }

  requireString(value: string | undefined, field: string): string {
    if (!value?.trim()) {
      throw new BadRequestException(`${field} is required`);
    }

    return value.trim();
  }

  providerDashboardUrl(target: DeploymentTargetSummary): string | null {
    const presentation = this.providerPresentation(target);
    return presentation?.dashboardUrl(this.presentationTarget(target)) ?? null;
  }

  providerConsoleUrl(target: DeploymentTargetSummary): string | null {
    const presentation = this.providerPresentation(target);
    return presentation?.consoleUrl(this.presentationTarget(target)) ?? null;
  }

  private providerPublicUrl(target: DeploymentTargetSummary): string | null {
    const presentation = this.providerPresentation(target);
    return (
      presentation?.publicUrl(
        this.presentationTarget(target),
        target.renderEnvironmentName === 'production' ||
          target.branchName === 'main'
          ? 'production'
          : 'preview',
      ) ?? null
    );
  }

  private providerPresentation(target: DeploymentTargetSummary) {
    return this.providerRegistry.find(target.provider)?.presentation;
  }

  private presentationTarget(target: DeploymentTargetSummary) {
    return {
      providerProjectId: target.providerProjectId,
      providerProjectName: target.providerProjectName,
      providerMetadata: target.providerMetadata,
      branchName: target.branchName,
    };
  }

  async resolveProviderToken(
    provider: EnvProvider,
    userId: string,
    input: {
      ownershipMode: string;
      providerConnectionId?: string;
    },
  ): Promise<{ token: string; connectionMetadata: Record<string, unknown> }> {
    if (input.ownershipMode === 'flowci_managed') {
      const config = this.configService.getOrThrow<AppConfig>('app');
      const policy = this.providerPolicy(provider);
      if (!policy) {
        throw new BadRequestException(
          `ALPHACI-managed ${provider} provisioning is not supported`,
        );
      }
      return {
        token: policy.resolveManagedToken({
          managedConfig: this.managedProviderConfig(config),
        }),
        connectionMetadata: {},
      };
    }

    if (!input.providerConnectionId) {
      throw new BadRequestException('providerConnectionId is required');
    }
    const connection =
      await this.providerConnectionsRepository.findActiveProviderConnection(
        input.providerConnectionId,
        userId,
      );
    if (!connection || connection.provider !== provider) {
      throw new NotFoundException('Provider connection not found');
    }

    return {
      token: this.encryptionService.decrypt(connection.encryptedToken),
      connectionMetadata: connection.metadata,
    };
  }

  providerPolicy(provider: EnvProvider): DeploymentProviderPolicy | undefined {
    return this.providerRegistry.find(provider)?.policy;
  }

  /** Whether a host pulls this provider's deployments instead of a workflow. */
  deliveredByHost(provider: EnvProvider): boolean {
    return (
      this.providerRegistry.find(provider)?.capabilities.connectivity ===
      'indirect'
    );
  }

  managedProviderConfig(
    config = this.configService.getOrThrow<AppConfig>('app'),
  ): Record<string, unknown> {
    return config.envProvisioning.flowciManaged;
  }

  liveProvidersEnabled(): boolean {
    const config = this.configService.getOrThrow<AppConfig>('app');
    return config.deploymentHistory?.liveProvidersEnabled ?? true;
  }

  supportedLogFilters(provider: EnvProvider): LogFilterKey[] {
    const capabilities = this.providerRegistry.find(provider)?.capabilities;
    return capabilities?.logFilters ? [...capabilities.logFilters] : [];
  }

  providerOperationInput(
    target: DeploymentTargetSummary,
  ): Record<string, unknown> {
    const policy = this.providerPolicy(target.provider);
    if (!policy) {
      return {};
    }
    return policy.resolveOperationInput({
      ownershipMode: target.ownershipMode ?? 'byo',
      providerMetadata: target.providerMetadata ?? {},
      managedConfig: this.managedProviderConfig(),
    });
  }

  /**
   * An authenticated handle on one target's provider, for callers that need to
   * act on the provider outside this service.
   *
   * Exposed rather than reimplemented: ownership, provider-token resolution and
   * the Vercel team scope are three things that must not drift between
   * callers, and each has a way of being subtly wrong on its own - a missing
   * ownership check leaks another workspace's target, a missing team scope
   * silently addresses the wrong Vercel account.
   */
  async providerContextForTarget(
    projectId: string,
    targetId: string,
    userId: string,
  ): Promise<{
    target: DeploymentTargetSummary;
    token: string;
    scope: { vercelTeamId?: string; vercelTeamSlug?: string };
  }> {
    const target = await this.getOwnedTargetOrThrow(
      projectId,
      targetId,
      userId,
    );
    const { token } = await this.resolveProviderToken(
      target.provider,
      userId,
      this.tokenResolutionInputFor(target),
    );

    return {
      target,
      token,
      scope: this.providerOperationInput(target),
    };
  }
}
