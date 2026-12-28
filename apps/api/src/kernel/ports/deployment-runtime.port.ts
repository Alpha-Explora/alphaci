import type {
  DeploymentOwnershipMode,
  DeploymentProvisioningRequest,
  DeploymentProvisioningTarget,
  DeploymentProvisioningResult,
  DeploymentTargetSummary,
  ServiceRuntimeContract,
  DeploymentDriftFinding,
  DeploymentDriftResponse,
  DeploymentDriftSeverity,
  DeploymentDriftSource,
  DeploymentDriftStatus,
  DeploymentHistoryResponse,
  DeploymentProvider,
  DeploymentSlot,
  DeploymentSuspension,
  EnvLane,
  EnvVarMetadata,
} from '@alphaci/api-contracts';

export type {
  DeploymentOwnershipMode,
  DeploymentProvisioningEnvSet,
  DeploymentProvisioningEnvVar,
  DeploymentProvisioningRequest,
  DeploymentProvisioningResult,
  DeploymentProvisioningTarget,
  DeploymentProvisioningTargetResult,
  DeploymentProvisioningVariableGroup,
  DeploymentStrategy,
  DeploymentTargetSummary,
  ServiceRuntimeContract,
  DeploymentDriftFinding,
  DeploymentDriftResponse,
  DeploymentDriftSeverity,
  DeploymentDriftSource,
  DeploymentDriftStatus,
  DeploymentHistoryItem,
  DeploymentHistoryMode,
  DeploymentHistoryResponse,
  DeploymentHistoryStatus,
  DeploymentProvider,
  DeploymentSlot,
  DeploymentSuspension,
  EnvVarMetadata,
  EnvVarProvisionStatus,
  ProjectDriftRepairAction,
  ProjectDriftRepairResponse,
} from '@alphaci/api-contracts';

export type DeploymentProviderId = DeploymentProvider;
export type DeploymentProvisioningAction = 'create' | 'register_existing';
export type DeploymentEnvironmentLane = EnvLane;
export type EnvProvider = DeploymentProvider;
export type EnvTargetSlot = DeploymentSlot;
export type EnvOwnershipMode = DeploymentOwnershipMode;

export interface DeploymentProvisioningInput {
  projectId: string;
  userId: string;
  repoFullName: string;
  githubAccessToken?: string;
  request: DeploymentProvisioningRequest | undefined;
}

export interface DeploymentProjectReference {
  projectId: string;
  userId: string;
  repoFullName: string;
  repoUrl?: string | null;
  workflowPath?: string | null;
  projectOptions?: Record<string, unknown> | null;
  serviceRuntime?: ServiceRuntimeContract | null;
}

export interface DeploymentProjectReferenceLookup {
  findProjectReference(
    projectId: string,
    userId: string,
  ): Promise<DeploymentProjectReference | null>;
  findProjectEnvironment(
    projectId: string,
    environmentId: string,
  ): Promise<DeploymentProjectEnvironment | null>;
  listProjectEnvironments(
    projectId: string,
  ): Promise<DeploymentProjectEnvironment[]>;
  listWorkspaceProjects(
    workspaceId: string,
  ): Promise<Array<{ projectId: string; repoFullName: string | null }>>;
}

export const DEPLOYMENT_PROJECT_REFERENCE_LOOKUP = Symbol(
  'DEPLOYMENT_PROJECT_REFERENCE_LOOKUP',
);

export interface DeploymentProjectEnvironment {
  id: string;
  slug: string;
  sourceBranch: string;
  role: 'production' | 'non_production';
  position: number;
}

export interface EnvironmentDeploymentTarget {
  id: string;
  projectId: string;
  environmentId: string;
  slot: 'backend' | 'frontend' | 'standalone';
  provider: string;
  providerProjectId: string;
  branchName: string;
}

export type EnvironmentTargetUnavailableReason =
  'absent' | 'missing' | 'failed';

export class EnvironmentTargetUnavailableError extends Error {
  constructor(readonly reason: EnvironmentTargetUnavailableReason) {
    super(
      reason === 'absent'
        ? 'No deployment target is configured for this environment and slot.'
        : 'The deployment target for this environment is ' + reason + '.',
    );
    this.name = 'EnvironmentTargetUnavailableError';
  }
}

export interface EnvironmentDeploymentTargetResolver {
  resolve(input: {
    projectId: string;
    environmentId: string;
    slot: EnvironmentDeploymentTarget['slot'];
  }): Promise<EnvironmentDeploymentTarget>;
}

export const ENVIRONMENT_DEPLOYMENT_TARGET_RESOLVER = Symbol(
  'ENVIRONMENT_DEPLOYMENT_TARGET_RESOLVER',
);

export interface DeploymentEnvironment {
  targetId: string;
  targetName: string;
  provider: DeploymentProvider;
  slot: DeploymentSlot;
  branch: string;
  environment: string | null;
  url: string | null;
  dashboardUrl: string;
}

export interface DeploymentHistoryQuery {
  listDeployments(
    project: DeploymentProjectReference,
  ): Promise<DeploymentHistoryResponse>;
  listEnvironments(
    project: DeploymentProjectReference,
  ): Promise<DeploymentEnvironment[]>;
  listSuspensions(
    project: DeploymentProjectReference,
  ): Promise<ReadonlyMap<string, DeploymentSuspension>>;
}

export const DEPLOYMENT_HISTORY_QUERY = Symbol('DEPLOYMENT_HISTORY_QUERY');

export interface DeploymentDriftFindingInput {
  projectId: string;
  targetId?: string | null;
  source: DeploymentDriftSource;
  severity: DeploymentDriftSeverity;
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

export interface DeploymentDriftQuery {
  listFindings(
    project: DeploymentProjectReference,
  ): Promise<DeploymentDriftResponse>;
  runDetection(
    project: DeploymentProjectReference,
    options?: { githubAccessToken?: string | null },
  ): Promise<DeploymentDriftResponse>;
  listProblems(
    projectIds: readonly string[],
  ): Promise<ReadonlyMap<string, string[]>>;
}

export const DEPLOYMENT_DRIFT_QUERY = Symbol('DEPLOYMENT_DRIFT_QUERY');

export interface DeploymentDriftFindingsStore {
  findActiveByProject(projectId: string): Promise<DeploymentDriftFinding[]>;
  findByIdForProject(
    projectId: string,
    findingId: string,
  ): Promise<DeploymentDriftFinding | null>;
  markStatus(findingId: string, status: 'resolved' | 'ignored'): Promise<void>;
  replaceActiveFindings(
    projectId: string,
    findings: DeploymentDriftFindingInput[],
    unchecked?: readonly string[],
  ): Promise<DeploymentDriftFinding[]>;
  listActiveErrorCodes(
    projectIds: readonly string[],
  ): Promise<ReadonlyMap<string, string[]>>;
  listCheckableProjects(): Promise<DeploymentProjectReference[]>;
}

export const DEPLOYMENT_DRIFT_FINDINGS_STORE = Symbol(
  'DEPLOYMENT_DRIFT_FINDINGS_STORE',
);

export type ProjectDriftFinding = DeploymentDriftFinding;
export type ProjectDriftFindingInput = DeploymentDriftFindingInput;
export type ProjectDriftResponse = DeploymentDriftResponse;
export type ProjectDriftSeverity = DeploymentDriftSeverity;
export type ProjectDriftSource = DeploymentDriftSource;
export type ProjectDriftStatus = DeploymentDriftStatus;

export interface DeploymentTargetsQuery {
  listDeploymentTargets(projectId: string): Promise<DeploymentTargetSummary[]>;
}

export const DEPLOYMENT_TARGETS_QUERY = Symbol('DEPLOYMENT_TARGETS_QUERY');

export interface DeploymentEnvMetadataQuery {
  listEnvMetadata(projectId: string): Promise<EnvVarMetadata[]>;
}

export const DEPLOYMENT_ENV_METADATA_QUERY = Symbol(
  'DEPLOYMENT_ENV_METADATA_QUERY',
);

export interface DeploymentTargetDeletion {
  deleteDeploymentTargetForUser(
    projectId: string,
    targetId: string,
    userId: string,
  ): Promise<boolean>;
}

export const DEPLOYMENT_TARGET_DELETION = Symbol('DEPLOYMENT_TARGET_DELETION');

export interface ProviderResourceDeleteFailure {
  targetId: string;
  provider: DeploymentProvider;
  providerProjectName: string;
  message: string;
}

export interface ProviderResourcesTeardownResult {
  deleted: Array<{
    targetId: string;
    provider: DeploymentProvider;
    providerProjectName: string;
  }>;
  failed: ProviderResourceDeleteFailure[];
}

export interface DeploymentProviderResourcesTeardown {
  deleteProviderResourcesForProject(
    projectId: string,
    userId: string,
  ): Promise<ProviderResourcesTeardownResult>;
}

export const DEPLOYMENT_PROVIDER_RESOURCES_TEARDOWN = Symbol(
  'DEPLOYMENT_PROVIDER_RESOURCES_TEARDOWN',
);

export interface DeploymentProvisioningFacade {
  provisionForProject(
    input: DeploymentProvisioningInput,
  ): Promise<DeploymentProvisioningResult>;
  crossLinkServiceUrls(input: {
    userId: string;
    request: DeploymentProvisioningRequest | undefined;
    groups: Array<{
      projectId: string;
      result: DeploymentProvisioningResult;
    }>;
  }): Promise<void>;
}

export const DEPLOYMENT_PROVISIONING_FACADE = Symbol(
  'DEPLOYMENT_PROVISIONING_FACADE',
);

export interface DeploymentProvisioningDefaultsPort {
  resolveDefaultCreateTarget(input: {
    role: DeploymentDefaultRole;
    serviceName: string;
    repoName: string;
    servicePath?: string | undefined;
  }): DeploymentProvisioningTarget | undefined;
}

export type DeploymentDefaultRole = 'backend' | 'frontend';

export const DEPLOYMENT_PROVISIONING_DEFAULTS = Symbol(
  'DEPLOYMENT_PROVISIONING_DEFAULTS',
);
