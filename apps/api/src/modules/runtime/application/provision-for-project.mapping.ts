import type { DeploymentProvisioningTarget } from '../core/deployment-provisioning.contract';
import type { CreateDeploymentTargetDto } from '../api/dto/create-deployment-target.dto';

const DEFAULT_TARGET_BRANCH = 'uat';

export function requestedBranch(target: { branchName?: string }): string {
  return target.branchName?.trim() || DEFAULT_TARGET_BRANCH;
}

function resolveCreateAction(
  target: DeploymentProvisioningTarget,
): CreateDeploymentTargetDto['action'] {
  return (
    target.action ??
    (target.renderDeployMethod === 'existing_service'
      ? 'register_existing'
      : 'create')
  );
}

const OPTIONAL_CREATE_FIELDS = [
  'environmentId',
  'providerConnectionId',
  'projectName',
  'providerProjectId',
  'providerProjectName',
  'rootDirectory',
  'buildCommand',
  'startCommand',
  'renderDeployMethod',
  'renderServiceType',
  'renderRuntime',
  'renderInstanceType',
  'renderRegion',
  'renderEnvironmentName',
  'dockerContext',
  'dockerfilePath',
] as const;

type OptionalCreateField = (typeof OPTIONAL_CREATE_FIELDS)[number];

function copyPresentOptionalFields(
  source: DeploymentProvisioningTarget,
): Partial<Pick<CreateDeploymentTargetDto, OptionalCreateField>> {
  const result: Partial<Pick<CreateDeploymentTargetDto, OptionalCreateField>> =
    {};
  for (const field of OPTIONAL_CREATE_FIELDS) {
    const value = source[field];
    if (value) {
      Object.assign(result, { [field]: value });
    }
  }
  return result;
}

export function toCreateDeploymentTargetDto(
  requestedTarget: DeploymentProvisioningTarget,
  defaultImageUrl: string | null,
): CreateDeploymentTargetDto {
  const dto: CreateDeploymentTargetDto = {
    action: resolveCreateAction(requestedTarget),
    slot: requestedTarget.slot,
    ownershipMode: requestedTarget.ownershipMode,
    provider: requestedTarget.provider,
    branchName: requestedBranch(requestedTarget),
    ...copyPresentOptionalFields(requestedTarget),
  };

  const imageUrl = requestedTarget.imageUrl || defaultImageUrl;
  if (imageUrl) {
    dto.imageUrl = imageUrl;
  }

  return dto;
}
