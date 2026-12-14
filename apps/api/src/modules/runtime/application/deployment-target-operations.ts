import { BadRequestException, NotFoundException } from '@nestjs/common';
import {
  DeploymentPolicyViolation,
  assertProviderSlotAllowed,
} from '../domain/deployment-target.policy';
import type {
  DeploymentTargetSyncResponse,
  DetachDeploymentTargetResponse,
} from '@alphaci/api-contracts';
import type { DetachDeploymentTargetDto } from '../api/dto/detach-deployment-target.dto';
import type { ProviderResourcesTeardownResult } from '../core/deployment-provisioning.contract';
import type { UpdateDeploymentTargetMetadataInput } from '../core/deployments.types';
import type {
  DeploymentTargetSupport,
  DeploymentTargetDeps,
} from './deployment-target-support';

/**
 * Changing a deployment target: its metadata, a sync from the provider, and
 * detaching it, with the provider resources behind a project's targets.
 */
export class DeploymentTargetOperations {
  private readonly clientRegistry: DeploymentTargetDeps['clientRegistry'];
  private readonly deploymentTargetsRepository: DeploymentTargetDeps['deploymentTargetsRepository'];
  private readonly providerRegistry: DeploymentTargetDeps['providerRegistry'];

  constructor(
    deps: DeploymentTargetDeps,
    private readonly support: DeploymentTargetSupport,
  ) {
    this.clientRegistry = deps.clientRegistry;
    this.deploymentTargetsRepository = deps.deploymentTargetsRepository;
    this.providerRegistry = deps.providerRegistry;
  }

  updateProviderMetadata(
    targetId: string,
    providerMetadata: Record<string, unknown>,
    status?: 'active' | 'missing' | 'failed',
  ) {
    return this.deploymentTargetsRepository.updateProviderMetadata(
      targetId,
      providerMetadata,
      status,
    );
  }

  async updateDeploymentTargetMetadata(
    projectId: string,
    targetId: string,
    userId: string,
    input: UpdateDeploymentTargetMetadataInput,
  ) {
    if (!this.support.projectTargetManagementEnabled()) {
      throw new BadRequestException('Project target management is disabled');
    }

    await this.support.assertProjectLifecycleAccess(projectId, userId);
    const existingTarget = await this.support.getOwnedTargetOrThrow(
      projectId,
      targetId,
      userId,
    );
    if (input.slot !== undefined) {
      try {
        assertProviderSlotAllowed(
          existingTarget.provider,
          input.slot,
          this.providerRegistry.find(existingTarget.provider),
        );
      } catch (error) {
        if (error instanceof DeploymentPolicyViolation) {
          throw new BadRequestException(error.policyError.message);
        }
        throw error;
      }
    }
    const target =
      await this.deploymentTargetsRepository.updateDeploymentTargetMetadataForUser(
        projectId,
        targetId,
        userId,
        this.normalizeMetadataUpdate(input),
      );
    if (!target) {
      throw new NotFoundException('Deployment target not found');
    }

    await this.support.recordTargetEvent({
      userId,
      projectId,
      eventCode: 'deployment_target_updated',
      title: 'Deployment target updated',
      body: `${target.providerProjectName} metadata was updated.`,
      metadata: {
        targetId: target.id,
        provider: target.provider,
        slot: target.slot,
      },
    });
    return target;
  }

  private normalizeMetadataUpdate(
    input: UpdateDeploymentTargetMetadataInput,
  ): UpdateDeploymentTargetMetadataInput {
    const normalized: UpdateDeploymentTargetMetadataInput = {};
    if (input.slot !== undefined) {
      normalized.slot = this.support.requireTargetSlot(input.slot);
    }
    if (input.providerProjectName !== undefined) {
      normalized.providerProjectName = this.support.requireString(
        input.providerProjectName,
        'providerProjectName',
      );
    }
    if (input.branchName !== undefined) {
      normalized.branchName = this.support.requireString(
        input.branchName,
        'branchName',
      );
    }
    if (input.rootDirectory !== undefined) {
      normalized.rootDirectory = input.rootDirectory?.trim() || null;
    }
    if (input.buildCommand !== undefined) {
      normalized.buildCommand = input.buildCommand?.trim() || null;
    }
    if (input.startCommand !== undefined) {
      normalized.startCommand = input.startCommand?.trim() || null;
    }
    if (input.renderEnvironmentName !== undefined) {
      normalized.renderEnvironmentName =
        input.renderEnvironmentName === null
          ? null
          : this.support.requireRenderEnvironment(input.renderEnvironmentName);
    }

    return normalized;
  }

  async syncDeploymentTarget(
    projectId: string,
    targetId: string,
    userId: string,
  ): Promise<DeploymentTargetSyncResponse> {
    if (!this.support.projectTargetManagementEnabled()) {
      throw new BadRequestException('Project target management is disabled');
    }

    await this.support.assertProjectLifecycleAccess(projectId, userId);
    let target = await this.support.getOwnedTargetOrThrow(
      projectId,
      targetId,
      userId,
    );
    const findings: Array<{
      code: string;
      severity: 'warning' | 'error';
      message: string;
    }> = [];

    if (!target.providerProjectId?.trim()) {
      findings.push({
        code: 'provider_project_id_missing',
        severity: 'warning',
        message: 'Provider project ID is not tracked for this target.',
      });
    }
    if (!target.branchName?.trim()) {
      findings.push({
        code: 'target_branch_missing',
        severity: 'warning',
        message: 'Branch metadata is not tracked for this target.',
      });
    }

    let mode: 'provider_live' | 'local_metadata' = 'local_metadata';
    if (target.providerProjectId?.trim()) {
      try {
        const { token } = await this.support.resolveProviderToken(
          target.provider,
          userId,
          this.support.tokenResolutionInputFor(target),
        );
        const status = await this.clientRegistry
          .getClient(target.provider)
          .getTargetStatus({
            token,
            targetId: target.providerProjectId,
            ...this.support.providerOperationInput(target),
          });
        mode = 'provider_live';
        if (!status.exists) {
          findings.push({
            code: 'provider_resource_missing',
            severity: 'error',
            message: `The ${target.provider} resource for this target no longer exists — it may have been deleted outside ALPHACI.`,
          });
        }
        // Backfill provider-specific fields (e.g. Render's ownerId) the live
        // check discovered but this target was never given — most commonly
        // targets registered via "use existing target" rather than created
        // by ALPHACI. This is what lets real log fetching self-heal on the
        // next sync instead of requiring a one-off registration-time fix.
        const discovered = Object.entries(status.metadata ?? {}).filter(
          ([key, value]) => Boolean(value) && !target.providerMetadata?.[key],
        );
        if (discovered.length > 0) {
          target =
            await this.deploymentTargetsRepository.updateProviderMetadata(
              target.id,
              { ...target.providerMetadata, ...Object.fromEntries(discovered) },
            );
        }
      } catch {
        mode = 'local_metadata';
        findings.push({
          code: 'provider_live_check_failed',
          severity: 'warning',
          message: `Could not reach ${target.provider} to verify live status — showing locally tracked metadata only.`,
        });
      }
    }

    const response = {
      mode,
      status: findings.length > 0 ? 'missing' : target.status,
      findings,
      target,
    };
    await this.support.recordTargetEvent({
      userId,
      projectId,
      eventCode: 'deployment_target_synced',
      title: 'Deployment target synced',
      body: `${target.providerProjectName} metadata was checked.`,
      metadata: {
        targetId: target.id,
        provider: target.provider,
        status: response.status,
        mode,
        findingCount: findings.length,
      },
    });
    return response;
  }

  async detachDeploymentTarget(
    projectId: string,
    targetId: string,
    userId: string,
    options?: DetachDeploymentTargetDto,
  ): Promise<DetachDeploymentTargetResponse> {
    if (!this.support.projectTargetManagementEnabled()) {
      throw new BadRequestException('Project target management is disabled');
    }

    const requiresProviderDelete = options?.deleteProviderResource === true;
    // Same bar with or without deleteProviderResource: the app_role
    // allow-list (admin | lead) now gates both, visibility first.
    await this.support.assertProjectLifecycleAccess(projectId, userId);
    // Load the target row before deleting anything locally — we need
    // providerProjectId/provider/ownershipMode/providerConnectionId to
    // attempt the live provider delete below, and the row disappears once
    // deleteDeploymentTargetForUser runs.
    const target = await this.support.getOwnedTargetOrThrow(
      projectId,
      targetId,
      userId,
    );

    let providerResourceDeleted = false;
    let providerDeleteError: string | undefined;
    if (requiresProviderDelete && target.providerProjectId?.trim()) {
      try {
        const { token } = await this.support.resolveProviderToken(
          target.provider,
          userId,
          this.support.tokenResolutionInputFor(target),
        );
        const result = await this.clientRegistry
          .getClient(target.provider)
          .deleteTarget({ token, targetId: target.providerProjectId });
        providerResourceDeleted = result.deleted;
      } catch (error) {
        // A failed provider call must never block the local detach — the
        // user should never be stuck unable to detach because a third-party
        // API had a bad moment.
        providerDeleteError = this.support.truncateErrorMessage(error);
      }
    }

    const deleted =
      await this.deploymentTargetsRepository.deleteDeploymentTargetForUser(
        projectId,
        targetId,
        userId,
      );
    if (!deleted) {
      throw new NotFoundException('Deployment target not found');
    }

    const body = providerResourceDeleted
      ? `${target.providerProjectName} and its live ${target.provider} resource were both removed.`
      : providerDeleteError
        ? `${target.providerProjectName} was detached from ALPHACI; local tracking removed, but the live resource could not be deleted automatically.`
        : 'Deployment target metadata was removed from ALPHACI.';

    await this.support.recordTargetEvent({
      userId,
      projectId,
      eventCode: 'deployment_target_detached',
      title: 'Deployment target detached',
      body,
      metadata: {
        targetId,
        deleteProviderResourceRequested: requiresProviderDelete,
        providerResourceDeleted,
        ...(providerDeleteError ? { providerDeleteError } : {}),
      },
    });
    return {
      detached: true,
      providerResourceDeleted,
      ...(providerDeleteError ? { providerDeleteError } : {}),
    };
  }

  /**
   * Deletes the live provider resource of every target on the project, for
   * project deletion. Leaves the target rows alone — the caller's project
   * delete cascades them — and never throws for a provider failure.
   */
  async deleteProviderResourcesForProject(
    projectId: string,
    userId: string,
  ): Promise<ProviderResourcesTeardownResult> {
    await this.support.getProjectOrThrow(projectId, userId);
    const targets =
      await this.deploymentTargetsRepository.listDeploymentTargets(projectId);

    const result: ProviderResourcesTeardownResult = { deleted: [], failed: [] };
    for (const target of targets) {
      if (!target.providerProjectId?.trim()) {
        continue;
      }
      const ref = {
        targetId: target.id,
        provider: target.provider,
        providerProjectName: target.providerProjectName,
      };
      try {
        const { token } = await this.support.resolveProviderToken(
          target.provider,
          userId,
          this.support.tokenResolutionInputFor(target),
        );
        const deleted = await this.clientRegistry
          .getClient(target.provider)
          .deleteTarget({ token, targetId: target.providerProjectId });
        if (deleted.deleted) {
          result.deleted.push(ref);
        } else {
          result.failed.push({
            ...ref,
            message: `${target.provider} reported the resource was not deleted.`,
          });
        }
      } catch (error) {
        result.failed.push({
          ...ref,
          message: this.support.truncateErrorMessage(error),
        });
      }
    }

    if (result.deleted.length > 0 || result.failed.length > 0) {
      await this.support.recordTargetEvent({
        userId,
        projectId,
        eventCode: 'deployment_provider_resources_deleted',
        title: 'Deployment provider resources deleted',
        body:
          result.failed.length === 0
            ? `Deleted ${result.deleted.length} live provider resource(s) as part of project deletion.`
            : `Deleted ${result.deleted.length} live provider resource(s); ${result.failed.length} could not be deleted and must be removed manually.`,
        metadata: { deleted: result.deleted, failed: result.failed },
      });
    }

    return result;
  }
}
