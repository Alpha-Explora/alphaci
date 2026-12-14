export type {
  DeploymentTargetSummary,
  EnvProvider,
  EnvVarMetadata,
} from './core/deployments.types';
export {
  type DeploymentProvider,
  type DeploymentProviderId,
} from './core/deployment-provider.contract';
export {
  DEFAULT_BACKEND_PROVIDER_ID,
  DEFAULT_FRONTEND_PROVIDER_ID,
} from './core/deployment-provider.defaults';
export { DeploymentProviderRegistry } from './core/deployment-provider.registry';
export {
  DeploymentProviderPolicyRegistry,
  type DeploymentProviderPolicy,
  type DeploymentProviderManagedQuota,
  type DeploymentProviderTargetPolicyInput,
  type DeploymentProviderTargetPolicyResult,
} from './domain/deployment-provider.policy';
export {
  buildDeploymentWorkflowFragment,
  WORKFLOW_FRAGMENTS,
  WorkflowFragmentRegistry,
  type WorkflowFragment,
  type WorkflowFragmentContext,
  type WorkflowFragmentResult,
  type WorkflowFragmentTarget,
  type WorkflowTargetExpansionContext,
  type WorkflowTargetExpansionInput,
} from './infrastructure/providers/core/workflow-fragment.registry';
export { createDefaultWorkflowFragmentRegistry } from './infrastructure/providers/core/default-workflow-fragment-registry';
export type { DeploymentProviderContract } from './contracts/deployment-provider.contract';
export type { DeploymentProvisioningContract } from './contracts/deployment-provisioning.contract';
export {
  DEPLOYMENT_USAGE_FACTS,
  type DeploymentUsageFact,
  type DeploymentUsageProviderId,
} from './core/deployment-usage.contract';
export {
  isOnpremMachineRoute,
  ONPREM_AGENT_THROTTLERS,
  OnpremMachineThrottlerGuard,
} from './api/onprem-machine-throttler.guard';

export type {
  ProjectDriftFinding,
  ProjectDriftFindingInput,
  ProjectDriftRepairAction,
  ProjectDriftRepairResponse,
  ProjectDriftResponse,
} from './application/project-drift.types';
