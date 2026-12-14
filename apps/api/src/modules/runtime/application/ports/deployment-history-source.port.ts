import type { DeploymentTargetSummary } from '../../core/deployments.types';
import type { DeploymentHistoryItem } from '#kernel/ports/deployment-runtime.port';

export interface DeploymentHistorySource {
  readonly provider: string;
  read(
    target: DeploymentTargetSummary,
    userId: string,
  ): Promise<DeploymentHistoryItem[]>;
}
