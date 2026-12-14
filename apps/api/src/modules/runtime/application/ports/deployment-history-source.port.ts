import type { DeploymentTargetSummary } from '../../core/deployments.types';
import type { DeploymentHistoryItem } from '../../core/deployment-provisioning.contract';

export interface DeploymentHistorySource {
  readonly provider: string;
  read(
    target: DeploymentTargetSummary,
    userId: string,
  ): Promise<DeploymentHistoryItem[]>;
}
