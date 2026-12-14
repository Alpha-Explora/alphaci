import type {
  DeploymentOwnershipMode as EnvOwnershipMode,
  DeploymentSlot as EnvTargetSlot,
  DeploymentStrategy,
  DeploymentTargetStatus,
  ProviderConnection as ProviderConnectionSummary,
  RenderEnvironmentName,
  RenderRuntime,
} from '@alphaci/api-contracts';

import type { DeploymentProviderId } from './deployment-provider-id';
import type { RenderServiceType } from './deployment-target.types';

export type {
  CustomDomain as CustomDomainSummary,
  DomainVerificationChallenge,
  EnvLane,
  EnvVarInput,
  EnvVarMetadata,
  EnvVarProvisionStatus,
  EnvVarScope,
} from '@alphaci/api-contracts';

export type { DeploymentProviderId } from './deployment-provider-id';
export type { RenderServiceType } from './deployment-target.types';

export type EnvProvider = DeploymentProviderId;

export type {
  DeploymentOwnershipMode as EnvOwnershipMode,
  DeploymentSlot as EnvTargetSlot,
  DeploymentStrategy,
  RenderDeployMethod,
  RenderEnvironmentName,
  RenderRuntime,
} from '@alphaci/api-contracts';
export type RenderDeploymentStrategy =
  'render_git_connected' | 'render_image_pushed' | 'render_existing_service';
export type VercelDeploymentStrategy =
  'vercel_git_connected' | 'vercel_ci_pushed';
export type { ProviderConnectionStatus } from '@alphaci/api-contracts';
export type { DeploymentTargetStatus } from '@alphaci/api-contracts';

export type { ProviderConnection as ProviderConnectionSummary } from '@alphaci/api-contracts';

export interface ProviderConnectionWithToken extends ProviderConnectionSummary {
  encryptedToken: string;
}

export interface DeploymentTargetSummary {
  id: string;
  projectId: string;
  environmentId?: string | null;
  slot: EnvTargetSlot;
  ownershipMode: EnvOwnershipMode;
  provider: EnvProvider;
  providerConnectionId: string | null;
  providerProjectId: string;
  providerProjectName: string;
  repoFullName: string;
  branchName: string;
  rootDirectory: string | null;
  buildCommand: string | null;
  startCommand: string | null;
  renderServiceType?: RenderServiceType | null;
  renderRuntime?: RenderRuntime | null;
  renderInstanceType?: string | null;
  renderRegion?: string | null;
  renderEnvironmentName?: RenderEnvironmentName | null;
  dockerContext?: string | null;
  dockerfilePath?: string | null;
  imageUrl?: string | null;
  environmentMap: Record<string, unknown>;
  deploymentStrategy: DeploymentStrategy;
  providerMetadata: Record<string, unknown>;
  status: DeploymentTargetStatus;
}

export type { UpdateDeploymentTargetRequest as UpdateDeploymentTargetMetadataInput } from '@alphaci/api-contracts';
