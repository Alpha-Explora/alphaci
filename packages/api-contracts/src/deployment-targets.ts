import type {
  DeploymentOwnershipMode,
  DeploymentStrategy,
  RenderDeployMethod,
  RenderEnvironmentName,
  RenderRuntime,
  RenderServiceType,
} from './deployment-provisioning.js';
import type { DeploymentProvider, DeploymentSlot } from './deployments.js';

/**
 * A project's deployment targets and the actions on one.
 *
 * GET /projects/:projectId/deployment-targets returns DeploymentTarget[], and
 * GET /projects/:projectId/environments/:environmentId/deployment-targets/:slot
 * one DeploymentTarget. POST (create), PATCH and PUT .../environment return
 * the DeploymentTargetSummary, without the links. POST .../sync returns
 * DeploymentTargetSyncResponse, DELETE DetachDeploymentTargetResponse, GET
 * .../actions DeploymentTargetActionsResponse, POST .../reinstall-secrets
 * ReinstallDeploymentSecretsResponse, POST .../rollback
 * RollbackDeploymentTargetResponse and POST .../rollback/resume
 * ResumeDeploymentTargetDeploysResponse. POST takes
 * CreateDeploymentTargetRequest, PATCH UpdateDeploymentTargetRequest and
 * DELETE DetachDeploymentTargetRequest.
 */

/**
 * A deployment target. The project overview lists these; create and update
 * return one.
 */
export interface DeploymentTargetSummary {
  id: string;
  projectId: string;
  environmentId?: string | null;
  slot: DeploymentSlot;
  ownershipMode: DeploymentOwnershipMode;
  provider: DeploymentProvider;
  providerConnectionId: string | null;
  providerProjectId: string;
  providerProjectName: string;
  repoFullName: string;
  branchName: string;
  rootDirectory: string | null;
  buildCommand: string | null;
  startCommand: string | null;
  /** Strings: a provider plugin may store its own values here. */
  renderServiceType?: string | null;
  renderRuntime?: string | null;
  renderInstanceType?: string | null;
  renderRegion?: string | null;
  renderEnvironmentName?: string | null;
  dockerContext?: string | null;
  dockerfilePath?: string | null;
  imageUrl?: string | null;
  environmentMap: Record<string, unknown>;
  deploymentStrategy: DeploymentStrategy;
  providerMetadata: Record<string, unknown>;
  status: 'active' | 'missing' | 'failed';
}

export type DeploymentTargetStatus = DeploymentTargetSummary['status'];

/** A target as the list and the environment lookup return it, with its links. */
export interface DeploymentTarget extends DeploymentTargetSummary {
  /** The live service URL, or null when the provider has none yet. */
  publicUrl: string | null;
  /** The provider's dashboard for this service, or null. */
  dashboardUrl: string | null;
}

export interface DeploymentTargetSyncResponse {
  mode: 'provider_live' | 'local_metadata';
  status: DeploymentTargetStatus;
  findings: Array<{
    code: string;
    severity: 'warning' | 'error';
    message: string;
  }>;
  target: DeploymentTargetSummary;
}

export interface DetachDeploymentTargetResponse {
  detached: true;
  providerResourceDeleted: boolean;
  providerDeleteError?: string;
}

export interface DeploymentTargetActionsResponse {
  targetId: string;
  provider: DeploymentProvider;
  actions: {
    sync: {
      enabled: boolean;
      mode: 'local_metadata' | 'provider_live';
    };
    detach: {
      enabled: boolean;
    };
    reinstallDeploymentSecrets:
      { enabled: true } | { enabled: false; reason: string };
    /** `resumable` while a Vercel rollback holds new production deploys. */
    rollback: {
      enabled: boolean;
      resumable: boolean;
      reason?: string;
    };
    openProviderDashboard: {
      enabled: boolean;
      url: string | null;
    };
    openProviderConsole: {
      enabled: boolean;
      url: string | null;
    };
  };
}

/**
 * A completed secrets reinstall. The records hold the secret and variable
 * NAMES the server wrote, never their values.
 */
export interface ReinstallDeploymentSecretsResponse {
  reinstalled: true;
  githubSecrets: Record<string, string>;
  githubVariables?: Record<string, string>;
}

/**
 * A rollback that holds new production deploys (Vercel), kept on the target's
 * `providerMetadata.rollback`.
 */
export interface DeploymentRollbackHold {
  deployId: string;
  commitSha: string | null;
  commitMessage: string | null;
  reason: string;
  rolledBackBy: string;
  rolledBackAt: string;
  /** Vercel stops moving new production deploys onto the domain until resumed. */
  holdsNewDeploys: boolean;
}

export interface RollbackDeploymentTargetResponse {
  rolledBack: true;
  targetId: string;
  /** The deploy now serving: Render's new rollback deploy, or the chosen Vercel deployment. */
  deployId: string;
  status: string;
  /** Set when the provider now holds new deploys until resumed (Vercel). */
  rollback: DeploymentRollbackHold | null;
}

export interface ResumeDeploymentTargetDeploysResponse {
  resumed: true;
  targetId: string;
  /** The deploy that went live again, or null when there was none to promote. */
  deployId: string | null;
}

/**
 * Body of POST /projects/:projectId/deployment-targets. Which combinations a
 * provider accepts is the provider plugin's to decide; an unknown provider is
 * a 400.
 */
export interface CreateDeploymentTargetRequest {
  action: 'create' | 'register_existing';
  /**
   * The project environment this target deploys: the branch is then that
   * environment's source branch. Omit it for the legacy branch path.
   */
  environmentId?: string;
  slot: DeploymentSlot;
  ownershipMode: DeploymentOwnershipMode;
  provider: DeploymentProvider;
  providerConnectionId?: string;
  providerProjectId?: string;
  providerProjectName?: string;
  projectName?: string;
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
  environmentMap?: Record<string, unknown>;
}

/** Body of PATCH .../deployment-targets/:targetId. A null clears a text field. */
export interface UpdateDeploymentTargetRequest {
  slot?: DeploymentSlot;
  providerProjectName?: string;
  branchName?: string;
  rootDirectory?: string | null;
  buildCommand?: string | null;
  startCommand?: string | null;
  renderEnvironmentName?: RenderEnvironmentName | null;
}

/** Body of DELETE .../deployment-targets/:targetId. */
export interface DetachDeploymentTargetRequest {
  /** Also delete the live provider resource. */
  deleteProviderResource?: boolean;
}
