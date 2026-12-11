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

  async reinstallDeploymentSecrets(
    projectId: string,
    targetId: string,
    userId: string,
    githubAccessToken: string | null,
  ): Promise<ReinstallDeploymentSecretsResponse> {
    if (!this.support.projectTargetManagementEnabled()) {
      throw new BadRequestException('Project target management is disabled');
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

  private rollbackDescriptor(target: DeploymentTargetSummary): {
    enabled: boolean;
    resumable: boolean;
    reason?: string;
  } {
    let client: ReturnType<ProviderClientRegistryPort['getClient']> | null;
    try {
      client = this.clientRegistry.getClient(target.provider);
    } catch {
      client = null;
    }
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
