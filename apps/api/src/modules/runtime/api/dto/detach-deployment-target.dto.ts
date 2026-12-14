import type { DetachDeploymentTargetRequest } from '@alphaci/api-contracts';

export class DetachDeploymentTargetDto implements DetachDeploymentTargetRequest {
  deleteProviderResource?: boolean;
}
