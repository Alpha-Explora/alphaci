import type { AppConfig } from '#kernel/config/app.config';
import {
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
  NotFoundException,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { CreateDeploymentTargetDto } from '../api/dto/create-deployment-target.dto';
import type { DeploymentProjectEnvironment } from '#kernel/ports/deployment-runtime.port';
import type { DeploymentProjectReference } from '../core/deployment-provisioning.contract';
import type { DeploymentProviderTargetPolicyResult } from '../domain/deployment-provider.policy';
import type {
  DeploymentTargetSummary,
  EnvTargetSlot,
} from '../core/deployments.types';
import { assertProviderSlotAllowed } from '../domain/deployment-target.policy';
import {
  buildCreateTargetPersistInput,
  buildCreateTargetTokenInput,
  buildProviderTargetRequest,
  mapSlotViolation,
} from './create-deployment-target.steps';
import { configureRepositoryReleaseSigning } from '#kernel/config/release-signing-provisioning';
import type {
  DeploymentTargetSupport,
  DeploymentTargetDeps,
} from './deployment-target-support';

const EMPTY_PROVIDER_TARGET_POLICY: DeploymentProviderTargetPolicyResult = {
  storage: {},
  providerInput: {},
  providerMetadata: {},
} as const;

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === '23505'
  );
}

/**
 * Creating a deployment target and attaching one to an environment: quota,
 * ownership and delivery checks, the provider resource, the GitHub
 * environment, release signing and the on-prem host assignment.
 */
export class DeploymentTargetProvisioning {
  private readonly capabilityResolver: DeploymentTargetDeps['capabilityResolver'];
  private readonly clientRegistry: DeploymentTargetDeps['clientRegistry'];
  private readonly configService: DeploymentTargetDeps['configService'];
  private readonly deploymentStrategyResolver: DeploymentTargetDeps['deploymentStrategyResolver'];
  private readonly deploymentTargetsRepository: DeploymentTargetDeps['deploymentTargetsRepository'];
  private readonly githubActions: DeploymentTargetDeps['githubActions'];
  private readonly onpremAssignment: DeploymentTargetDeps['onpremAssignment'];
  private readonly projectReferenceLookup: DeploymentTargetDeps['projectReferenceLookup'];
  private readonly providerRegistry: DeploymentTargetDeps['providerRegistry'];
  private readonly usageQuotaService: DeploymentTargetDeps['usageQuotaService'];

  constructor(
    deps: DeploymentTargetDeps,
    private readonly support: DeploymentTargetSupport,
  ) {
    this.capabilityResolver = deps.capabilityResolver;
    this.clientRegistry = deps.clientRegistry;
    this.configService = deps.configService;
    this.deploymentStrategyResolver = deps.deploymentStrategyResolver;
    this.deploymentTargetsRepository = deps.deploymentTargetsRepository;
    this.githubActions = deps.githubActions;
    this.onpremAssignment = deps.onpremAssignment;
    this.projectReferenceLookup = deps.projectReferenceLookup;
    this.providerRegistry = deps.providerRegistry;
    this.usageQuotaService = deps.usageQuotaService;
  }

  /**
   * Adds a target to a project. A user adding an on-prem target passes
   * `signing`, and the repository's release signing is configured first. The
   * provisioning path passes nothing: it configures signing once for the whole
   * project before its targets are created.
   */
  async createDeploymentTarget(
    projectId: string,
    userId: string,
    requested: CreateDeploymentTargetDto,
    signing?: { githubAccessToken: string | null },
  ) {
    const project = await this.support.assertProjectLifecycleAccess(
      projectId,
      userId,
    );
    // Environment checks run before quota, provider, and GitHub calls, so a
    // rejected request leaves nothing behind.
    const environment =
      requested.environmentId !== undefined
        ? await this.availableEnvironment(
            projectId,
            requested.environmentId,
            requested.slot,
            requested.branchName,
          )
        : null;
    const dto: CreateDeploymentTargetDto = environment
      ? { ...requested, branchName: environment.sourceBranch }
      : requested;
    await this.assertWithinQuota(userId, projectId, 'deployment_targets');
    const definition = this.providerRegistry.find(dto.provider);
    const availability = definition?.isEnabled();
    if (definition && availability && !availability.enabled) {
      throw new BadRequestException(
        availability.reason ?? definition.label + ' is not available here.',
      );
    }
    // A host-delivered provider is the customer's own machine: it sits outside
    // the managed-or-own-account choice, needs no connection, and is only a
    // record here. The host pulls its environment's releases.
    const hostDelivered = this.support.deliveredByHost(dto.provider);
    if (
      hostDelivered &&
      !this.capabilityResolver.deployment().has('runtime.managed-host-delivery')
    )
      throw new NotFoundException('Managed host delivery is not available');
    if (hostDelivered) {
      if (!environment) {
        throw new BadRequestException(
          (definition?.label ?? dto.provider) +
            ' targets belong to a project environment; pass environmentId.',
        );
      }
      if (dto.ownershipMode !== 'byo') {
        throw new BadRequestException(
          (definition?.label ?? dto.provider) +
            " targets run on the customer's own host; use ownershipMode byo.",
        );
      }
    } else {
      this.assertOwnershipModeAllowed(dto);
    }
    if (environment) {
      await this.assertEnvironmentDelivery(
        projectId,
        environment,
        hostDelivered,
      );
    }
    try {
      assertProviderSlotAllowed(dto.provider, dto.slot, definition);
    } catch (error) {
      mapSlotViolation(error);
    }
    const providerPolicy = this.support.providerPolicy(dto.provider);
    if (
      dto.ownershipMode === 'flowci_managed' &&
      providerPolicy?.managedQuota
    ) {
      await this.assertWithinQuota(
        userId,
        projectId,
        providerPolicy.managedQuota.quotaCode,
      );
    }
    // Platform-wide capacity guard: managed targets share provider accounts, so
    // cap the aggregate across all users. The provider id is data here; quota
    // policy stays inside the provider plugin.
    if (
      dto.ownershipMode === 'flowci_managed' &&
      providerPolicy?.managedQuota
    ) {
      await this.usageQuotaService.assertManagedFleetCapacity({
        providerId: dto.provider,
        ...providerPolicy.managedQuota,
      });
    }
    const providerAuth = hostDelivered
      ? { token: '', connectionMetadata: {} }
      : await this.support.resolveProviderToken(
          dto.provider,
          userId,
          buildCreateTargetTokenInput(dto),
        );
    const deploymentStrategy = this.deploymentStrategyResolver.resolve({
      provider: dto.provider,
      ownershipMode: dto.ownershipMode,
      action: dto.action,
      renderDeployMethod: dto.renderDeployMethod,
    });
    /*
     * A provider with a policy never answers `provider_native`; the resolver
     * only falls back to it when the policy was not reached. That fallback
     * used to be accepted, and it cost every managed target its pipeline
     * secrets: the installers act only on the provider's own strategies, so
     * all 13 Render and Vercel targets were created, reported as provisioned,
     * and left with deploy jobs reading secrets nothing ever wrote.
     *
     * Checked here, before anything is created at the provider, so a wiring
     * fault stops the target outright instead of leaving a live service with
     * no way to deploy to it.
     */
    if (providerPolicy && deploymentStrategy === 'provider_native') {
      throw new InternalServerErrorException(
        `The deployment strategy for ${dto.provider} could not be resolved, so no target was created. This is a server configuration fault, not a problem with the project.`,
      );
    }
    const providerTargetPolicy =
      providerPolicy?.resolveTarget(
        buildProviderTargetRequest({
          dto,
          connectionMetadata: providerAuth.connectionMetadata,
          managedConfig: this.support.managedProviderConfig(),
        }),
      ) ?? EMPTY_PROVIDER_TARGET_POLICY;

    if (environment && !hostDelivered) {
      await this.provisionGithubEnvironment(project, userId, environment);
    }

    if (hostDelivered && signing) {
      await this.configureSigningForHostTarget(
        project.repoFullName,
        dto.provider,
        signing.githubAccessToken,
      );
    }
    const hostLabel =
      dto.providerProjectName?.trim() || dto.projectName?.trim() || dto.slot;
    const target = hostDelivered
      ? {
          id: hostLabel,
          name: hostLabel,
          provider: dto.provider,
          metadata: {},
        }
      : dto.action === 'create'
        ? await this.clientRegistry.getClient(dto.provider).createTarget({
            token: providerAuth.token,
            repoFullName: project.repoFullName,
            projectName: this.support.requireString(
              dto.projectName,
              'projectName',
            ),
            branchName: dto.branchName?.trim() || 'uat',
            ...(dto.rootDirectory?.trim()
              ? { rootDirectory: dto.rootDirectory.trim() }
              : {}),
            ...(dto.buildCommand?.trim()
              ? { buildCommand: dto.buildCommand.trim() }
              : {}),
            ...(dto.startCommand?.trim()
              ? { startCommand: dto.startCommand.trim() }
              : {}),
            deploymentStrategy,
            ...providerTargetPolicy.providerInput,
            ...(dto.imageUrl?.trim() ? { imageUrl: dto.imageUrl.trim() } : {}),
          })
        : {
            id: this.support.requireString(
              dto.providerProjectId,
              'providerProjectId',
            ),
            name: this.support.requireString(
              dto.providerProjectName,
              'providerProjectName',
            ),
            provider: dto.provider,
            metadata: providerTargetPolicy.providerMetadata,
          };

    let created: DeploymentTargetSummary;
    try {
      created = await this.deploymentTargetsRepository.createDeploymentTarget({
        ...buildCreateTargetPersistInput({
          projectId,
          dto,
          repoFullName: project.repoFullName,
          target,
          providerTargetPolicy,
          deploymentStrategy,
        }),
        environmentId: environment?.id ?? null,
      });
    } catch (error) {
      if (environment && isUniqueViolation(error)) {
        throw new ConflictException(
          'This environment already has a ' + dto.slot + ' target.',
        );
      }
      throw error;
    }
    await this.support.recordTargetEvent({
      userId,
      projectId,
      eventCode: 'deployment_target_created',
      title: 'Deployment target created',
      body: `${created.providerProjectName} was attached to this project.`,
      metadata: {
        targetId: created.id,
        provider: created.provider,
        slot: created.slot,
        environmentId: created.environmentId ?? null,
      },
    });
    await this.assignHostAutomatically(created, projectId, userId);
    return created;
  }

  /**
   * An on-prem target joining an environment needs a machine and host ports.
   * With one healthy machine in the workspace that needs no choice, so the
   * environment is (re)assigned now; otherwise Hosting asks later.
   */
  private async assignHostAutomatically(
    target: { provider: string; environmentId?: string | null },
    projectId: string,
    userId: string,
  ) {
    if (!target.environmentId || !this.support.deliveredByHost(target.provider))
      return;
    await this.onpremAssignment.ensureAutomaticAssignment(
      projectId,
      target.environmentId,
      userId,
    );
  }

  /**
   * Operator mapping for a legacy target: attach it to an environment whose
   * source branch it already deploys. The target ID is kept, so its env-var
   * metadata and custom domains stay attached.
   */
  async attachEnvironment(
    projectId: string,
    targetId: string,
    userId: string,
    environmentId: unknown,
  ): Promise<DeploymentTargetSummary> {
    const project = await this.support.assertProjectLifecycleAccess(
      projectId,
      userId,
    );
    const target = await this.support.getOwnedTargetOrThrow(
      projectId,
      targetId,
      userId,
    );
    if (target.environmentId) {
      if (target.environmentId === environmentId) return target;
      throw new ConflictException(
        'This target already belongs to another environment.',
      );
    }
    const environment = await this.availableEnvironment(
      projectId,
      environmentId,
      target.slot,
      target.branchName,
    );
    await this.assertEnvironmentDelivery(
      projectId,
      environment,
      this.support.deliveredByHost(target.provider),
    );
    await this.provisionGithubEnvironment(project, userId, environment);

    let attached: DeploymentTargetSummary | null;
    try {
      attached = await this.deploymentTargetsRepository.attachEnvironment(
        projectId,
        targetId,
        environment.id,
      );
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          'This environment already has a ' + target.slot + ' target.',
        );
      }
      throw error;
    }
    if (!attached) {
      throw new ConflictException(
        'The target changed while it was being attached. Reload and retry.',
      );
    }
    await this.support.recordTargetEvent({
      userId,
      projectId,
      eventCode: 'deployment_target_updated',
      title: 'Deployment target attached to an environment',
      body:
        attached.providerProjectName + ' now deploys ' + environment.slug + '.',
      metadata: {
        targetId: attached.id,
        provider: attached.provider,
        slot: attached.slot,
        environmentId: environment.id,
      },
    });
    await this.assignHostAutomatically(attached, projectId, userId);
    return attached;
  }

  /** The environment a new target may use: this project's, on its branch, and free for the slot. */
  private async availableEnvironment(
    projectId: string,
    environmentId: unknown,
    slot: EnvTargetSlot,
    branchName: string | undefined,
  ): Promise<DeploymentProjectEnvironment> {
    const id = this.support.requireEnvironmentId(environmentId);
    const environment =
      await this.projectReferenceLookup.findProjectEnvironment(projectId, id);
    if (!environment) throw new NotFoundException('Environment not found');
    const branch = branchName?.trim();
    if (branch && branch !== environment.sourceBranch) {
      throw new BadRequestException(
        'The target branch must be the environment source branch (' +
          environment.sourceBranch +
          ').',
      );
    }
    const existing =
      await this.deploymentTargetsRepository.findEnvironmentTarget(
        projectId,
        environment.id,
        slot,
      );
    if (existing) {
      throw new ConflictException(
        'This environment already has a ' + slot + ' target.',
      );
    }
    return environment;
  }

  private async provisionGithubEnvironment(
    project: DeploymentProjectReference,
    userId: string,
    environment: DeploymentProjectEnvironment,
  ): Promise<void> {
    await this.githubActions.ensureDeploymentEnvironment({
      userId,
      repoFullName: project.repoFullName,
      environmentName: environment.slug,
      sourceBranch: environment.sourceBranch,
    });
  }

  private async assertWithinQuota(
    userId: string,
    projectId: string,
    limitCode: string,
  ): Promise<void> {
    try {
      await this.usageQuotaService.assertWithinLimit(userId, limitCode);
    } catch (error) {
      await this.support.recordTargetEvent({
        userId,
        projectId,
        eventCode: 'quota_blocked',
        title: 'Quota blocked action',
        body: `Quota ${limitCode} blocked this action.`,
        metadata: { limitCode },
      });
      throw error;
    }
  }

  /**
   * Enforce the single ownership mode this deployment offers (see
   * capabilities.controller and ENV_PROVISIONING_OWNERSHIP_MODE):
   *  - 'flowci_managed' (internal): deployments are centralized on the
   *    organization's Render/Vercel; bring-your-own is not available.
   *  - 'byo' (external/sold): managed hosting is archived; users connect their
   *    own provider accounts.
   */
  private assertOwnershipModeAllowed(dto: CreateDeploymentTargetDto): void {
    const configuredMode =
      this.configService.getOrThrow<AppConfig>('app').envProvisioning
        .ownershipMode;

    if (configuredMode === 'flowci_managed') {
      if (dto.ownershipMode !== 'flowci_managed') {
        throw new BadRequestException(
          `This workspace centralizes deployments on the organization's ${dto.provider} account. Bring-your-own ${dto.provider} hosting is not available here.`,
        );
      }
      return;
    }

    if (dto.ownershipMode === 'flowci_managed') {
      throw new BadRequestException(
        `Managed ${dto.provider} hosting is archived. Connect your own ${dto.provider} account and use BYO hosting for new targets.`,
      );
    }
  }

  /**
   * A host verifies the releases its environment consumes, so an on-prem target
   * is refused until the repository can sign them. The refusal names the step to
   * take. No target is created when it is raised. The repository is written only
   * after the trust check passes, so a refused target leaves no key material
   * behind.
   */
  private async configureSigningForHostTarget(
    repoFullName: string,
    provider: string,
    githubAccessToken: string | null,
  ): Promise<void> {
    if (!githubAccessToken) {
      throw new UnauthorizedException(
        'GitHub access token not found. Re-authenticate via GitHub OAuth.',
      );
    }
    const [owner = '', repo = ''] = repoFullName.split('/');
    const problem = await configureRepositoryReleaseSigning({
      github: this.githubActions,
      read: (key) => this.configService.get<string>(key),
      deliveredByHost: (name) => this.support.deliveredByHost(name),
      accessToken: githubAccessToken,
      owner,
      repo,
      targets: [{ provider }],
      untrusted: 'refuse',
    });
    if (problem) throw new UnprocessableEntityException(problem);
  }

  /**
   * An environment is delivered one way: all its targets by the workflow, or
   * all by its host. A promotion creates one deployment for the environment,
   * reported by one party.
   */
  private async assertEnvironmentDelivery(
    projectId: string,
    environment: DeploymentProjectEnvironment,
    hostDelivered: boolean,
  ): Promise<void> {
    const existing =
      await this.deploymentTargetsRepository.listDeploymentTargets(
        projectId,
        environment.id,
      );
    if (
      existing.some(
        ({ provider }) =>
          this.support.deliveredByHost(provider) !== hostDelivered,
      )
    ) {
      throw new ConflictException(
        environment.slug +
          (hostDelivered
            ? ' already has hosted targets'
            : ' already has on-prem targets') +
          '; every target in an environment must be delivered the same way.',
      );
    }
  }
}
