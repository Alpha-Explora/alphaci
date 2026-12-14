import {
  BadRequestException,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  DEPLOY_ROLLBACK_METADATA_KEY,
  type DeployRollbackState,
  readRollbackState,
  rollbackCandidate,
  rollbackReasonProblem,
} from '../domain/deploy-rollback.policy';
import type {
  DeploymentTargetActionsResponse,
  ReinstallDeploymentSecretsResponse,
  ResumeDeploymentTargetDeploysResponse,
  RollbackDeploymentTargetResponse,
} from '@alphaci/api-contracts';
import type { DeploymentTargetSummary } from '../core/deployments.types';
import type { ProviderClientRegistryPort } from './ports/provider-client-registry.port';
import { canManageHosting } from '#kernel/rules/persona-access.rules';
import { forbidden } from '#kernel/http/coded-errors';
import type {
  DeploymentTargetSupport,
  DeploymentTargetDeps,
} from './deployment-target-support';

/**
 * What a person may do on a target beyond editing it: reinstall its
 * deployment secrets, roll back a deploy, and resume deploys after a
 * rollback.
 */
export class DeploymentTargetActions {
  private readonly appRoleLookup: DeploymentTargetDeps['appRoleLookup'];
  private readonly ciSecretsInstallers: DeploymentTargetDeps['ciSecretsInstallers'];
  private readonly clientRegistry: DeploymentTargetDeps['clientRegistry'];
  private readonly deploymentTargetsRepository: DeploymentTargetDeps['deploymentTargetsRepository'];
  private readonly projectReferenceLookup: DeploymentTargetDeps['projectReferenceLookup'];

  constructor(
    deps: DeploymentTargetDeps,
    private readonly support: DeploymentTargetSupport,
  ) {
    this.appRoleLookup = deps.appRoleLookup;
    this.ciSecretsInstallers = deps.ciSecretsInstallers;
    this.clientRegistry = deps.clientRegistry;
    this.deploymentTargetsRepository = deps.deploymentTargetsRepository;
    this.projectReferenceLookup = deps.projectReferenceLookup;
  }

  async getDeploymentTargetActions(
    projectId: string,
    targetId: string,
    userId: string,
  ): Promise<DeploymentTargetActionsResponse> {
    if (!this.support.projectTargetManagementEnabled()) {
      throw new BadRequestException('Project target management is disabled');
    }

    const target = await this.support.getOwnedTargetOrThrow(
      projectId,
      targetId,
      userId,
    );

    return {
      targetId: target.id,
      provider: target.provider,
      actions: {
        // Capability descriptor, not an outcome: mirrors what
        // syncDeploymentTarget will *attempt* — a live provider check when a
        // providerProjectId is tracked (outcome still depends on live
        // reachability at call time), or a local-metadata-only check when
        // there's nothing to look up against.
        sync: {
          enabled: true,
          mode: target.providerProjectId?.trim()
            ? ('provider_live' as const)
            : ('local_metadata' as const),
        },
        detach: {
          enabled: true,
        },
        reinstallDeploymentSecrets: this.reinstallSecretsDescriptor(target),
        rollback: this.rollbackDescriptor(target),
        openProviderDashboard: {
          enabled: this.support.providerDashboardUrl(target) !== null,
          url: this.support.providerDashboardUrl(target),
        },
        openProviderConsole: {
          enabled: this.support.providerConsoleUrl(target) !== null,
          url: this.support.providerConsoleUrl(target),
        },
      },
    };
  }

  /**
   * Whether the reinstall action can do anything for this target: only a
   * provider WITH an installer registered, whose installer's own `supports()`
   * accepts this target's deployment strategy, can be asked to reinstall
   * anything — the same test `installCiSecretsIfSupported` already applies
   * during provisioning (see project-deployment-provisioning.service.ts).
   * Currently that means Vercel CI-pushed targets and Render image-pushed /
   * existing-service targets; a Git-connected Vercel project or a Render
   * native-Git target has no CI secrets of its own to reinstall.
   */
  private reinstallSecretsDescriptor(
    target: DeploymentTargetSummary,
  ): { enabled: true } | { enabled: false; reason: string } {
    const installer = this.ciSecretsInstallers.get(target.provider);
    if (installer?.supports(target)) {
      return { enabled: true };
    }

    return {
      enabled: false,
      reason: installer
        ? `${target.provider} has no CI secrets to reinstall for a ${target.deploymentStrategy} deployment.`
        : `No CI secrets installer is registered for ${target.provider}.`,
    };
  }

  /**
   * Re-runs this target's CI secrets install — the same step provisioning
   * performs once, up front (see
   * ProjectDeploymentProvisioningService.installCiSecretsIfSupported) —
   * without recreating anything at the provider. For a target whose secrets
   * were never installed (an early provisioning failure, a provider that
   * added bypass-secret support after this target already existed) or whose
   * installed secrets need rotating.
   *
   * Requires the signed-in user's own GitHub token, the same way every other
   * GitHub-writing endpoint in this codebase reads it — a missing token
   * answers with the same "sign in again" wording `syncProjects` uses rather
   * than a generic 401, since there is nothing else this call can do without
   * one.
   */
  async reinstallDeploymentSecrets(
    projectId: string,
    targetId: string,
    userId: string,
    githubAccessToken: string | null,
  ): Promise<ReinstallDeploymentSecretsResponse> {
    if (!this.support.projectTargetManagementEnabled()) {
      throw new BadRequestException('Project target management is disabled');
    }

    // Visibility first (getOwnedTargetOrThrow's own getProjectOrThrow — 404
    // for a project/target this user cannot see), then the persona check:
    // app_role admin | member (see persona-access.rules.ts's
    // canManageHosting), the sole authority now — this rewrites
    // the repository's deployment credentials, and for an ALPHACI-managed
    // target that means writing the platform's own provider token, the
    // same bar Detach sets for touching a provider.
    const target = await this.support.getOwnedTargetOrThrow(
      projectId,
      targetId,
      userId,
    );
    const role = await this.appRoleLookup.findAppRole(userId);
    if (!canManageHosting(role)) {
      throw forbidden(
        'PROJECT_ROLE_FORBIDDEN',
        'Only Developers and admins can reinstall deployment secrets.',
      );
    }

    const installer = this.ciSecretsInstallers.get(target.provider);
    if (!installer?.supports(target)) {
      throw new BadRequestException(
        `${target.provider} has no CI secrets to reinstall for a ${target.deploymentStrategy} deployment.`,
      );
    }
    if (!githubAccessToken) {
      throw new UnauthorizedException(
        'GitHub access token not found. Re-authenticate via GitHub OAuth.',
      );
    }

    const result = await installer.installForTarget({
      githubAccessToken,
      repoFullName: target.repoFullName,
      userId,
      providerConnectionId: target.providerConnectionId,
      target,
      environmentSlug: await this.environmentSlugFor(
        projectId,
        target.environmentId,
      ),
    });

    // Persisted the same way provisioning persists it, so a target reinstalled
    // by hand reads identically to one whose secrets were written at create
    // time — nothing downstream (the actions descriptor above, the setup
    // panel) can tell the two apart.
    const providerMetadata = {
      ...target.providerMetadata,
      githubSecrets: result.githubSecrets,
      ...(result.githubVariables
        ? { githubVariables: result.githubVariables }
        : {}),
    };
    await this.deploymentTargetsRepository.updateProviderMetadata(
      target.id,
      providerMetadata,
    );

    await this.support.recordTargetEvent({
      userId,
      projectId,
      eventCode: 'deployment_target_ci_secrets_reinstalled',
      title: 'Deployment CI secrets reinstalled',
      body: `${target.providerProjectName}'s CI secrets were reinstalled on ${target.repoFullName}.`,
      metadata: {
        targetId: target.id,
        provider: target.provider,
        githubSecrets: Object.keys(result.githubSecrets),
        ...(result.githubVariables
          ? { githubVariables: Object.keys(result.githubVariables) }
          : {}),
      },
    });

    return {
      reinstalled: true,
      githubSecrets: result.githubSecrets,
      ...(result.githubVariables
        ? { githubVariables: result.githubVariables }
        : {}),
    };
  }

  /**
   * Puts an earlier deploy of this service back live, from inside ALPHACI, so
   * nobody needs the provider's dashboard. Developers and admins only, the
   * same bar as every other hosting action (canManageHosting). Only a deploy
   * that went live and is not live now can be chosen, and a reason is
   * required: it goes into the Audit trail with who did it.
   *
   * Render redeploys the old build as a new "rollback" deploy and keeps
   * deploying as usual, so the next pipeline deploy replaces it. Vercel's
   * Instant Rollback holds new production deploys off the domains until
   * resumeDeploymentTarget, so the hold is kept on the target for the UI.
   */
  /** The slug of the environment a target belongs to; null for a legacy target. */
  async environmentSlugFor(
    projectId: string,
    environmentId: string | null | undefined,
  ): Promise<string | null> {
    if (!environmentId) return null;
    const environment =
      await this.projectReferenceLookup.findProjectEnvironment(
        projectId,
        environmentId,
      );
    return environment?.slug ?? null;
  }

  async rollbackDeploymentTarget(
    projectId: string,
    targetId: string,
    userId: string,
    body: { deployId?: unknown; reason?: unknown } | null | undefined,
  ): Promise<RollbackDeploymentTargetResponse> {
    const { target, client } = await this.rollbackContext(
      projectId,
      targetId,
      userId,
    );
    if (!client.rollbackDeploy || !client.getDeployHistory) {
      throw new BadRequestException(
        `${target.provider} deploys cannot be rolled back from ALPHACI.`,
      );
    }
    const deployId =
      typeof body?.deployId === 'string' ? body.deployId.trim() : '';
    if (!deployId)
      throw new BadRequestException('Choose the deploy to put back.');
    const reasonProblem = rollbackReasonProblem(body?.reason);
    if (reasonProblem) throw new BadRequestException(reasonProblem);
    const reason = String(body?.reason).trim();

    const input = await this.providerInputFor(target, userId);
    const held = readRollbackState(target.providerMetadata);
    const candidate = rollbackCandidate({
      provider: target.provider,
      deployId,
      events: await client.getDeployHistory(input),
      rollback: held,
    });
    if (!candidate.ok) throw new ConflictException(candidate.reason);

    const result = await client.rollbackDeploy({ ...input, deployId });
    const rollback: DeployRollbackState | null = result.holdsNewDeploys
      ? {
          deployId,
          commitSha: candidate.event.commitSha,
          commitMessage: candidate.event.commitMessage,
          reason,
          rolledBackBy: userId,
          rolledBackAt: new Date().toISOString(),
          holdsNewDeploys: true,
        }
      : null;
    await this.storeRollbackState(target, rollback);

    const shortSha = candidate.event.commitSha?.slice(0, 7) ?? deployId;
    await this.support.recordTargetEvent({
      userId,
      projectId,
      eventCode: 'deployment_target_rolled_back',
      title: `${target.providerProjectName} rolled back to ${shortSha}`,
      body: `${target.providerProjectName} is back on ${shortSha}: ${reason}`,
      metadata: {
        targetId: target.id,
        provider: target.provider,
        deployId,
        commitSha: candidate.event.commitSha,
        reason,
        holdsNewDeploys: result.holdsNewDeploys,
      },
    });

    return {
      rolledBack: true,
      targetId: target.id,
      deployId: result.deployId,
      status: result.status,
      rollback,
    };
  }

  /**
   * Ends a Vercel rollback: the newest production deploy goes back live and
   * new production deploys reach the domains again.
   */
  async resumeDeploymentTargetDeploys(
    projectId: string,
    targetId: string,
    userId: string,
  ): Promise<ResumeDeploymentTargetDeploysResponse> {
    const { target, client } = await this.rollbackContext(
      projectId,
      targetId,
      userId,
    );
    const held = readRollbackState(target.providerMetadata);
    if (!held)
      throw new ConflictException('This service is not held on a rollback.');
    if (!client.resumeDeploys) {
      throw new BadRequestException(
        `${target.provider} has no rollback to resume.`,
      );
    }

    const { deployId } = await client.resumeDeploys(
      await this.providerInputFor(target, userId),
    );
    await this.storeRollbackState(target, null);
    await this.support.recordTargetEvent({
      userId,
      projectId,
      eventCode: 'deployment_target_rollback_resumed',
      title: `${target.providerProjectName} deploys resumed`,
      body: `${target.providerProjectName} is no longer held on ${held.commitSha?.slice(0, 7) ?? held.deployId}; new deploys go live again.`,
      metadata: {
        targetId: target.id,
        provider: target.provider,
        deployId,
        rolledBackTo: held.deployId,
      },
    });

    return { resumed: true, targetId: target.id, deployId };
  }

  /** The owned target and its client, once the caller may act on its hosting at all. */
  private async rollbackContext(
    projectId: string,
    targetId: string,
    userId: string,
  ) {
    if (!this.support.projectTargetManagementEnabled()) {
      throw new BadRequestException('Project target management is disabled');
    }
    if (!this.support.liveProvidersEnabled()) {
      throw new BadRequestException(
        'Live provider calls are off in this deployment.',
      );
    }
    const target = await this.support.getOwnedTargetOrThrow(
      projectId,
      targetId,
      userId,
    );
    const role = await this.appRoleLookup.findAppRole(userId);
    if (!canManageHosting(role)) {
      throw forbidden(
        'PROJECT_ROLE_FORBIDDEN',
        'Only Developers and admins can roll back a deployment.',
      );
    }
    if (!target.providerProjectId?.trim()) {
      throw new BadRequestException(
        'This service is not linked to a provider yet. Run Sync first.',
      );
    }
    return { target, client: this.clientRegistry.getClient(target.provider) };
  }

  /** Token, provider id and team scope for one call on this target's provider. */
  private async providerInputFor(
    target: DeploymentTargetSummary,
    userId: string,
  ) {
    const { token } = await this.support.resolveProviderToken(
      target.provider,
      userId,
      this.support.tokenResolutionInputFor(target),
    );
    return {
      token,
      targetId: target.providerProjectId,
      ...this.support.providerOperationInput(target),
    };
  }

  private async storeRollbackState(
    target: DeploymentTargetSummary,
    rollback: DeployRollbackState | null,
  ): Promise<void> {
    const metadata: Record<string, unknown> = {
      ...(target.providerMetadata ?? {}),
    };
    if (rollback) metadata[DEPLOY_ROLLBACK_METADATA_KEY] = rollback;
    else if (!(DEPLOY_ROLLBACK_METADATA_KEY in metadata)) return;
    else delete metadata[DEPLOY_ROLLBACK_METADATA_KEY];
    await this.deploymentTargetsRepository.updateProviderMetadata(
      target.id,
      metadata,
    );
  }

  /** Whether Roll back is offered for this target, and whether a hold can be resumed. */
  private rollbackDescriptor(target: DeploymentTargetSummary): {
    enabled: boolean;
    resumable: boolean;
    reason?: string;
  } {
    let client: ReturnType<ProviderClientRegistryPort['getClient']> | null =
      null;
    try {
      client = this.clientRegistry.getClient(target.provider);
    } catch {
      // A provider without a registered client offers no rollback.
    }
    // Presence checks only (`in`), so no method is pulled off its client.
    const supported =
      client !== null &&
      'rollbackDeploy' in client &&
      'getDeployHistory' in client;
    const resumable =
      client !== null &&
      'resumeDeploys' in client &&
      readRollbackState(target.providerMetadata) !== null;
    if (!supported) {
      return {
        enabled: false,
        resumable,
        reason: `${target.provider} deploys cannot be rolled back from ALPHACI.`,
      };
    }
    return { enabled: true, resumable };
  }
}
