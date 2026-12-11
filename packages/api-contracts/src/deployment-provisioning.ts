import type { DeploymentProvider, DeploymentSlot } from './deployments.js';
import type { EnvLane } from './env-vars.js';

/**
 * Hosting set up while a project is created: what POST /projects accepts
 * under `deploymentProvisioning`, and the DeploymentProvisioningResult it
 * returns for each target.
 */

/** `byo` uses the customer's provider account; `flowci_managed` uses ALPHACI's. */
export type DeploymentOwnershipMode = 'byo' | 'flowci_managed';

/** Strategy identifiers belong to the provider plugin that implements them. */
export type DeploymentStrategy = string;

export type RenderServiceType =
  'web_service' | 'private_service' | 'background_worker' | 'cron_job';

export type RenderRuntime =
  'node' | 'python' | 'ruby' | 'go' | 'rust' | 'elixir' | 'docker';

export type RenderDeployMethod =
  'managed_image' | 'byo_image' | 'native_git' | 'existing_service';

/**
 * Render's own environment naming on a deployment target. Not EnvLane: it is
 * a Render setting stored on the target, with its own database constraint.
 */
export type RenderEnvironmentName = 'dev' | 'test' | 'uat' | 'production';

export interface DeploymentProvisioningEnvVar {
  key: string;
  value: string;
}

export interface DeploymentProvisioningEnvSet {
  lane: EnvLane;
  /** Omitted on preview means "the branch this target tracks". */
  gitBranch?: string;
  vars: DeploymentProvisioningEnvVar[];
}

export interface DeploymentProvisioningTarget {
  action?: 'create' | 'register_existing';
  /** Project environment this target deploys; set by environment-aware creation. */
  environmentId?: string;
  /**
   * The slug of one of the environments created with the project: the target
   * applies to that environment only and replaces the shared one for its slot.
   */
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
  /** Strings: a provider plugin may store values the Render lists above lack. */
  renderServiceType?: string | null;
  renderRuntime?: string | null;
  renderInstanceType?: string | null;
  renderRegion?: string | null;
  renderEnvironmentName?: RenderEnvironmentName | null;
  dockerContext?: string | null;
  dockerfilePath?: string | null;
  imageUrl?: string | null;
  /** Branch this target tracks. Names the branch for a preview-lane write. */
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

/**
 * What a generated app's container serves: the port it listens on and the
 * path that answers a health check, declared per scaffold.
 */
export interface ServiceRuntimeContract {
  /** The deployment slot this app fills. */
  slot: 'frontend' | 'backend';
  containerPort: number;
  /** Starts with `/`. */
  healthPath: string;
}
