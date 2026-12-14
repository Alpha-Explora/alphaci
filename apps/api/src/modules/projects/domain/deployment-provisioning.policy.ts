import { normalizeRepoShape } from './repo-shape';
import type {
  DeploymentProvisioningRequestDto,
  DeploymentProvisioningTargetDto,
} from '../api/dto/create-project.dto';
import type {
  DeploymentProviderId,
  DeploymentProvisioningDefaultsPort,
} from '#kernel/ports/deployment-runtime.port';

export type ProvisioningSlot = DeploymentProvisioningTargetDto['slot'];

export function filterDeploymentProvisioningRequest(
  request: DeploymentProvisioningRequestDto | undefined,
  slots: ProvisioningSlot[],
): DeploymentProvisioningRequestDto | undefined {
  if (!request) {
    return undefined;
  }

  return {
    enabled: request.enabled,
    ...(request.variableGroups
      ? { variableGroups: request.variableGroups }
      : {}),
    ...(request.sharedEnv ? { sharedEnv: request.sharedEnv } : {}),
    targets: request.targets.filter((target) => slots.includes(target.slot)),
  };
}

export function combineDeploymentProvisioningResults<
  TTarget extends { status: string },
>(
  results: Array<{ status: string; targets: TTarget[] }>,
): {
  status: 'completed' | 'partial' | 'failed' | 'skipped';
  targets: TTarget[];
} {
  const targets = results.flatMap((result) => result.targets);
  if (targets.length === 0) {
    return { status: 'skipped', targets: [] };
  }

  const failedCount = targets.filter(
    (target) => target.status === 'failed',
  ).length;

  return {
    status:
      failedCount === 0
        ? 'completed'
        : failedCount === targets.length
          ? 'failed'
          : 'partial',
    targets,
  };
}

export function skippedDeploymentProvisioning(): {
  status: 'skipped';
  targets: never[];
} {
  return { status: 'skipped', targets: [] };
}

export function isBackendProjectType(projectTypeId: string): boolean {
  return !/(react|next|frontend|web|ui)/i.test(projectTypeId);
}

export function withDefaultCreateDeploymentProvisioning(input: {
  request: DeploymentProvisioningRequestDto | undefined;
  projectTypeId: string;
  serviceName: string;
  repoName: string;
  servicePath?: string | undefined;
  deploymentProvisioningDefaults?:
    DeploymentProvisioningDefaultsPort | undefined;
}): DeploymentProvisioningRequestDto | undefined {
  if (input.request?.enabled === false) {
    return input.request;
  }

  const role: 'backend' | 'frontend' = isBackendProjectType(input.projectTypeId)
    ? 'backend'
    : 'frontend';

  const defaultTarget =
    input.deploymentProvisioningDefaults?.resolveDefaultCreateTarget({
      role,
      serviceName: input.serviceName,
      repoName: input.repoName,
      servicePath: input.servicePath,
    });
  if (!defaultTarget) {
    return input.request;
  }

  const slotsForRole =
    role === 'backend' ? ['backend', 'standalone'] : ['frontend', 'standalone'];
  const existingTargets = input.request?.targets ?? [];
  const hasDefaultProviderTarget = existingTargets.some(
    (target) =>
      slotsForRole.includes(target.slot) &&
      target.provider === defaultTarget.provider,
  );
  if (hasDefaultProviderTarget) {
    return {
      ...input.request,
      enabled: true,
      targets: existingTargets,
    };
  }

  return {
    enabled: true,
    ...(input.request?.variableGroups
      ? { variableGroups: input.request.variableGroups }
      : {}),
    ...(input.request?.sharedEnv ? { sharedEnv: input.request.sharedEnv } : {}),
    targets: [...existingTargets, defaultTarget],
  };
}

export function withDefaultFrontendDeploymentProvisioning(input: {
  request: DeploymentProvisioningRequestDto | undefined;
  serviceName: string;
  repoName: string;
  servicePath?: string | undefined;
  deploymentProvisioningDefaults?:
    DeploymentProvisioningDefaultsPort | undefined;
}): DeploymentProvisioningRequestDto | undefined {
  if (input.request?.enabled === false) {
    return input.request;
  }
  const existingTargets = input.request?.targets ?? [];
  if (existingTargets.some((target) => target.slot === 'frontend')) {
    return input.request;
  }

  const defaultTarget =
    input.deploymentProvisioningDefaults?.resolveDefaultCreateTarget({
      role: 'frontend',
      serviceName: input.serviceName,
      repoName: input.repoName,
      servicePath: input.servicePath,
    });
  if (defaultTarget?.slot !== 'frontend') {
    return input.request;
  }

  return {
    ...input.request,
    enabled: true,
    targets: [...existingTargets, defaultTarget],
  };
}

export function withRepoShapeRootDirectory(
  request: DeploymentProvisioningRequestDto | undefined,
  repoShape: string | null | undefined,
): DeploymentProvisioningRequestDto | undefined {
  if (!request) {
    return undefined;
  }
  if (normalizeRepoShape(repoShape) === 'microservices') {
    return request;
  }

  return {
    ...request,
    targets: request.targets.map((target) => {
      const looksLikeSlotDefault =
        target.rootDirectory === 'backend' ||
        target.rootDirectory === 'frontend';

      return looksLikeSlotDefault ? { ...target, rootDirectory: '.' } : target;
    }),
  };
}

export function forceManagedProvisioning(
  request: DeploymentProvisioningRequestDto | undefined,
  deliveredByHost: (provider: string) => boolean = () => false,
): DeploymentProvisioningRequestDto | undefined {
  if (!request) {
    return undefined;
  }

  return {
    ...request,
    targets: request.targets.map((target) => {
      if (deliveredByHost(target.provider)) return target;
      const managedTarget = {
        ...target,
        ownershipMode: 'flowci_managed' as const,
      };
      delete managedTarget.providerConnectionId;
      return managedTarget;
    }),
  };
}

export function extractDeploymentProvider(
  request: DeploymentProvisioningRequestDto | undefined,
  slot: ProvisioningSlot,
): DeploymentProviderId | undefined {
  if (!request?.enabled || !request.targets?.length) return undefined;
  return request.targets.find((target) => target.slot === slot)?.provider;
}

export function resolveSingleRepoDeploymentSlots(
  request: DeploymentProvisioningRequestDto | undefined,
): ProvisioningSlot[] {
  if (!request?.enabled || !request.targets?.length) {
    return ['standalone'];
  }

  const slots = request.targets
    .map((target) => target.slot)
    .filter((slot): slot is ProvisioningSlot =>
      ['standalone', 'frontend', 'backend'].includes(slot),
    );

  return slots.length > 0 ? Array.from(new Set(slots)) : ['standalone'];
}
