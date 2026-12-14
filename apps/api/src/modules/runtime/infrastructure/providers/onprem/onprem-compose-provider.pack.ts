import type { DeploymentProvider } from '../../../core/deployment-provider.contract';
import type { RuntimeProviderPack } from '../../../core/provider-pack';
import { onpremComposeWorkflowFragment } from './onprem-compose-workflow.fragment';
import type { DeploymentHistorySource } from '../../../application/ports/deployment-history-source.port';

export function createOnpremComposeProviderPack(input: {
  provider: DeploymentProvider;
  historySource?: DeploymentHistorySource;
}): RuntimeProviderPack {
  return {
    id: input.provider.id,
    provider: input.provider,
    workflowFragment: onpremComposeWorkflowFragment,
    ...(input.historySource ? { historySource: input.historySource } : {}),
  };
}
