import type {
  DeploymentOwnershipMode,
  DeploymentStrategy,
  RenderDeployMethod,
  RenderEnvironmentName,
  RenderRuntime,
  RenderServiceType,
} from './deployment-provisioning.js';
import type { DeploymentProvider, DeploymentSlot } from './deployments.js';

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

export interface DeploymentTarget extends DeploymentTargetSummary {
  publicUrl: string | null;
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

export interface ReinstallDeploymentSecretsResponse {
  reinstalled: true;
  githubSecrets: Record<string, string>;
  githubVariables?: Record<string, string>;
}

export interface DeploymentRollbackHold {
  deployId: string;
  commitSha: string | null;
  commitMessage: string | null;
  reason: string;
  rolledBackBy: string;
  rolledBackAt: string;
  holdsNewDeploys: boolean;
}

export interface RollbackDeploymentTargetResponse {
  rolledBack: true;
  targetId: string;
  deployId: string;
  status: string;
  rollback: DeploymentRollbackHold | null;
}

export interface ResumeDeploymentTargetDeploysResponse {
  resumed: true;
  targetId: string;
  deployId: string | null;
}

export interface CreateDeploymentTargetRequest {
  action: 'create' | 'register_existing';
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

export interface UpdateDeploymentTargetRequest {
  slot?: DeploymentSlot;
  providerProjectName?: string;
  branchName?: string;
  rootDirectory?: string | null;
  buildCommand?: string | null;
  startCommand?: string | null;
  renderEnvironmentName?: RenderEnvironmentName | null;
}

export interface DetachDeploymentTargetRequest {
  deleteProviderResource?: boolean;
}
