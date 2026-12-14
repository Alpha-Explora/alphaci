import type { DeploymentProvider, DeploymentSlot } from './deployments.js';
import type { EnvLane } from './env-vars.js';

export type DeploymentOwnershipMode = 'byo' | 'flowci_managed';

export type DeploymentStrategy = string;

export type RenderServiceType =
  'web_service' | 'private_service' | 'background_worker' | 'cron_job';

export type RenderRuntime =
  'node' | 'python' | 'ruby' | 'go' | 'rust' | 'elixir' | 'docker';

export type RenderDeployMethod =
  'managed_image' | 'byo_image' | 'native_git' | 'existing_service';

export type RenderEnvironmentName = 'dev' | 'test' | 'uat' | 'production';

export interface DeploymentProvisioningEnvVar {
  key: string;
  value: string;
}

export interface DeploymentProvisioningEnvSet {
  lane: EnvLane;
  gitBranch?: string;
  vars: DeploymentProvisioningEnvVar[];
}

export interface DeploymentProvisioningTarget {
  action?: 'create' | 'register_existing';
  environmentId?: string;
  environmentSlug?: string;
  slot: DeploymentSlot;
  provider: DeploymentProvider;
  ownershipMode: DeploymentOwnershipMode;
  providerConnectionId?: string;
  projectName?: string;
  providerProjectId?: string;
  providerProjectName?: string;
  branchName?: string;
  rootDirectory?: string;
  buildCommand?: string;
  startCommand?: string;
  renderDeployMethod?: RenderDeployMethod;
  renderServiceType?: RenderServiceType;
  renderRuntime?: RenderRuntime;
  renderInstanceType?: string;
  renderRegion?: string;
  renderEnvironmentName?: RenderEnvironmentName;
  dockerContext?: string;
  dockerfilePath?: string;
  imageUrl?: string;
  env?: DeploymentProvisioningEnvSet[];
}

export interface DeploymentProvisioningVariableGroup {
  name?: string;
  provider: DeploymentProvider;
  appliesTo?: 'all' | 'selected';
  targetBranches?: string[];
  env: DeploymentProvisioningEnvSet[];
}

export interface DeploymentProvisioningRequest {
  enabled: boolean;
  variableGroups?: DeploymentProvisioningVariableGroup[];
  sharedEnv?: DeploymentProvisioningEnvSet[];
  targets: DeploymentProvisioningTarget[];
}

export interface DeploymentProvisioningTargetResult {
  slot: DeploymentSlot;
  provider: DeploymentProvider;
  ownershipMode: DeploymentOwnershipMode;
  deploymentStrategy: DeploymentStrategy | null;
  status: 'created' | 'registered' | 'failed';
  deploymentTargetId: string | null;
  providerProjectId: string | null;
  providerProjectName: string | null;
  providerMetadata: Record<string, unknown>;
  renderServiceType?: string | null;
  renderRuntime?: string | null;
  renderInstanceType?: string | null;
  renderRegion?: string | null;
  renderEnvironmentName?: RenderEnvironmentName | null;
  dockerContext?: string | null;
  dockerfilePath?: string | null;
  imageUrl?: string | null;
  branchName?: string | null;
  errorSummary: string | null;
  env: Array<{
    lane: EnvLane;
    gitBranch: string | null;
    provisioned: Array<{ key: string; status: 'provisioned' }>;
    failed: Array<{ key: string; status: 'failed'; errorSummary: string }>;
  }>;
}

export interface DeploymentProvisioningResult {
  status: 'skipped' | 'completed' | 'partial' | 'failed';
  targets: DeploymentProvisioningTargetResult[];
}

export interface ServiceRuntimeContract {
  slot: 'frontend' | 'backend';
  containerPort: number;
  healthPath: string;
}
