import { ConflictException, NotFoundException } from '@nestjs/common';
import type { DeploymentTarget } from '@alphaci/api-contracts';
import {
  type EnvironmentDeploymentTarget,
  EnvironmentTargetUnavailableError,
} from '#kernel/ports/deployment-runtime.port';
import type {
  DeploymentTargetSupport,
  DeploymentTargetDeps,
} from './deployment-target-support';

export class DeploymentTargetReads {
  private readonly deploymentTargetsRepository: DeploymentTargetDeps['deploymentTargetsRepository'];
  private readonly projectReferenceLookup: DeploymentTargetDeps['projectReferenceLookup'];

  constructor(
    deps: DeploymentTargetDeps,
    private readonly support: DeploymentTargetSupport,
  ) {
    this.deploymentTargetsRepository = deps.deploymentTargetsRepository;
    this.projectReferenceLookup = deps.projectReferenceLookup;
  }

  async listDeploymentTargets(
    projectId: string,
    userId: string,
    environmentId?: string,
  ): Promise<DeploymentTarget[]> {
    await this.support.getProjectOrThrow(projectId, userId);
    if (environmentId !== undefined)
      this.support.requireEnvironmentId(environmentId);
    const targets =
      await this.deploymentTargetsRepository.listDeploymentTargets(
        projectId,
        environmentId,
      );

    return Promise.all(
      targets.map(async (target) => ({
        ...target,
        publicUrl: await this.support.targetPublicUrl(target),
        dashboardUrl: this.support.providerDashboardUrl(target),
      })),
    );
  }

  async getEnvironmentTarget(
    projectId: string,
    environmentId: string,
    slot: string,
    userId: string,
  ): Promise<DeploymentTarget> {
    await this.support.getProjectOrThrow(projectId, userId);
    this.support.requireEnvironmentId(environmentId);
    const environment =
      await this.projectReferenceLookup.findProjectEnvironment(
        projectId,
        environmentId,
      );
    if (!environment) throw new NotFoundException('Environment not found');
    const target = await this.deploymentTargetsRepository.findEnvironmentTarget(
      projectId,
      environmentId,
      this.support.requireTargetSlot(slot),
    );
    if (!target) {
      throw new NotFoundException(
        new EnvironmentTargetUnavailableError('absent').message,
      );
    }
    if (target.status !== 'active') {
      throw new ConflictException(
        new EnvironmentTargetUnavailableError(target.status).message,
      );
    }
    return {
      ...target,
      publicUrl: await this.support.targetPublicUrl(target),
      dashboardUrl: this.support.providerDashboardUrl(target),
    };
  }

  async resolve(input: {
    projectId: string;
    environmentId: string;
    slot: EnvironmentDeploymentTarget['slot'];
  }): Promise<EnvironmentDeploymentTarget> {
    const target = await this.deploymentTargetsRepository.findEnvironmentTarget(
      input.projectId,
      input.environmentId,
      input.slot,
    );
    if (!target) throw new EnvironmentTargetUnavailableError('absent');
    if (target.status !== 'active') {
      throw new EnvironmentTargetUnavailableError(target.status);
    }
    return {
      id: target.id,
      projectId: target.projectId,
      environmentId: input.environmentId,
      slot: target.slot,
      provider: target.provider,
      providerProjectId: target.providerProjectId,
      branchName: target.branchName,
    };
  }
}
