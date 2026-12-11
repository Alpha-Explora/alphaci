import {
  BadRequestException,
  HttpException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { AppConfig } from '#kernel/config/app.config';
import { AuditEventPublisher } from '#kernel/events/platform-event-publisher.js';
import type { DeploymentTargetSummary } from '../core/deployments.types';
import { DeploymentTargetsRepository } from '../infrastructure/repositories/deployment-targets.repository';
import {
  PROVIDER_RELEASER_REGISTRY,
  type ProviderReleaseHandle,
  type ProviderReleaserRegistryPort,
} from './ports/provider-releaser.port';

export interface StartReleaseInput {
  projectId: string;
  slot: string;
  branch: string;
  commitSha: string;
  artifact?: string | undefined;
  runUrl?: string | undefined;
  targetId?: string | undefined;
  environmentId?: string | undefined;
}

export interface ReleaseView {
  releaseId: string;
  status: ProviderReleaseHandle['status'];
  serviceUrl: string | null;
  healthcheckUrl: string | null;
  message: string | null;
}

const RELEASE_ID_SEPARATOR = '.';

@Injectable()
export class ReleasesService {
  private readonly logger = new Logger(ReleasesService.name);

  constructor(
    private readonly deploymentTargets: DeploymentTargetsRepository,
    @Inject(PROVIDER_RELEASER_REGISTRY)
    private readonly releasers: ProviderReleaserRegistryPort,
    private readonly configService: ConfigService,
    private readonly auditEvents: AuditEventPublisher,
  ) {}

  async startRelease(input: StartReleaseInput): Promise<ReleaseView> {
    this.assertEnabled();

    const target = await this.findTarget(input);
    const releaser = this.releaserFor(target);

    this.logger.log(
      `Releasing ${target.provider}/${target.slot} ${input.branch} for project ${input.projectId} at ${input.commitSha}`,
    );

    let handle: ProviderReleaseHandle;
    try {
      handle = await releaser.start({
        target,
        branch: input.branch,
        commitSha: input.commitSha,
        ...(input.artifact ? { artifact: input.artifact } : {}),
      });
    } catch (error) {
      await this.recordFailure(target, input, error);
      throw error;
    }

    await this.persistMetadata(target, handle);
    return this.toView(target, handle);
  }

  async getRelease(input: {
    projectId: string;
    releaseId: string;
  }): Promise<ReleaseView> {
    this.assertEnabled();

    const separator = input.releaseId.indexOf(RELEASE_ID_SEPARATOR);
    if (separator <= 0 || separator === input.releaseId.length - 1) {
      throw new NotFoundException('Unknown release');
    }

    const targetId = input.releaseId.slice(0, separator);
    const providerReleaseId = input.releaseId.slice(separator + 1);

    const targets = await this.deploymentTargets.listDeploymentTargets(
      input.projectId,
    );
    const target = targets.find((candidate) => candidate.id === targetId);
    if (!target) {
      throw new NotFoundException('Unknown release');
    }

    const releaser = this.releaserFor(target);
    const handle = await releaser.check({ target, providerReleaseId });
    return this.toView(target, handle);
  }

  private async persistMetadata(
    target: DeploymentTargetSummary,
    handle: ProviderReleaseHandle,
  ): Promise<void> {
    const updates = handle.providerMetadataUpdates;
    if (!updates || Object.keys(updates).length === 0) {
      return;
    }
    try {
      await this.deploymentTargets.mergeProviderMetadata(target.id, updates);
    } catch (error) {
      this.logger.warn(
        `Release metadata for target ${target.id} was not saved: ${String(error)}`,
      );
    }
  }

  private async recordFailure(
    target: DeploymentTargetSummary,
    input: StartReleaseInput,
    error: unknown,
  ): Promise<void> {
    const message =
      error instanceof HttpException
        ? error.message
        : 'The release failed unexpectedly';
    this.logger.warn(
      `Release of ${target.provider}/${target.slot} ${input.branch} for project ${input.projectId} failed: ${message}`,
    );
    await this.auditEvents.recordProjectEvent({
      projectId: input.projectId,
      actorUserId: null,
      eventCode: 'deployment_release_failed',
      message,
      metadata: {
        provider: target.provider,
        slot: target.slot,
        branch: input.branch,
        commitSha: input.commitSha,
        deploymentTargetId: target.id,
      },
    });
  }

  private async findTarget(
    input: StartReleaseInput,
  ): Promise<DeploymentTargetSummary> {
    const targets = await this.deploymentTargets.listDeploymentTargets(
      input.projectId,
    );
    const slot = input.slot.trim();
    const branch = input.branch.trim();

    if (input.targetId) {
      return this.findTargetById(targets, input, slot);
    }

    const target = targets.find(
      (candidate) =>
        candidate.slot === slot && (candidate.branchName ?? '') === branch,
    );

    if (!target) {
      const available = targets
        .map(
          (candidate) => `${candidate.slot}/${candidate.branchName ?? 'none'}`,
        )
        .join(', ');
      throw new NotFoundException(
        `This project has no ${slot} deployment target for '${branch}'.` +
          (available ? ` It has: ${available}.` : ' It has none at all.'),
      );
    }

    return target;
  }

  private findTargetById(
    targets: readonly DeploymentTargetSummary[],
    input: StartReleaseInput,
    slot: string,
  ): DeploymentTargetSummary {
    const target = targets.find((candidate) => candidate.id === input.targetId);
    if (!target) {
      throw new NotFoundException(
        'This project has no such deployment target.',
      );
    }
    if (target.slot !== slot) {
      throw new BadRequestException(
        `That target deploys the ${target.slot} slot, not ${slot}.`,
      );
    }
    if (input.environmentId && target.environmentId !== input.environmentId) {
      throw new BadRequestException(
        'That target does not belong to the environment being released.',
      );
    }
    return target;
  }

  private releaserFor(target: DeploymentTargetSummary) {
    const releaser = this.releasers.get(target.provider);
    if (!releaser) {
      throw new BadRequestException(
        `${target.provider} deployments are performed by the pipeline itself, so there is nothing to release here.`,
      );
    }

    if (!releaser.supports(target)) {
      throw new BadRequestException(
        `The ${target.provider} releaser does not handle this target ` +
          `(strategy '${target.deploymentStrategy}', ownership '${target.ownershipMode}').`,
      );
    }

    return releaser;
  }

  private toView(
    target: DeploymentTargetSummary,
    handle: ProviderReleaseHandle,
  ): ReleaseView {
    const serviceUrl = handle.serviceUrl ?? null;
    return {
      releaseId: `${target.id}${RELEASE_ID_SEPARATOR}${handle.providerReleaseId}`,
      status: handle.status,
      serviceUrl,
      healthcheckUrl: null,
      message: handle.message ?? null,
    };
  }

  private assertEnabled(): void {
    const config = this.configService.getOrThrow<AppConfig>('app');
    if (!config.envProvisioning.enabled) {
      throw new ServiceUnavailableException(
        'Deployment provisioning is disabled in this deployment, so releases are not available.',
      );
    }
  }
}
