import type {
  DeploymentStrategy,
  EnvProvider,
  EnvVarInput,
  EnvVarScope,
  RenderEnvironmentName,
  RenderRuntime,
  RenderServiceType,
  DomainVerificationChallenge,
} from '../../core/deployments.types';
import type {
  DeploymentLogLine,
  DeploymentLogsWindow,
  LogDirection,
} from '../../core/deployment-logs.types';

export interface ProviderAccountSummary {
  id: string;
  name: string;
  metadata?: Record<string, unknown>;
}

export interface ProviderDeploymentTarget {
  id: string;
  name: string;
  provider: EnvProvider;
  metadata?: Record<string, unknown>;
}

export interface ProviderProvisionResult {
  provisioned: Array<{ key: string; status: 'provisioned' }>;
  failed: Array<{ key: string; status: 'failed'; errorSummary: string }>;
}

export interface CreateProviderTargetInput {
  token: string;
  repoFullName: string;
  projectName: string;
  branchName: string;
  rootDirectory?: string;
  buildCommand?: string;
  startCommand?: string;
  deploymentStrategy?: DeploymentStrategy;
  renderServiceType?: RenderServiceType;
  renderRuntime?: RenderRuntime;
  renderInstanceType?: string;
  renderRegion?: string;
  renderEnvironmentName?: RenderEnvironmentName;
  dockerContext?: string;
  dockerfilePath?: string;
  imageUrl?: string;
  vercelOrgId?: string;
  vercelTeamId?: string;
  vercelTeamSlug?: string;
}

export interface UpsertProviderEnvInput extends EnvVarScope {
  token: string;
  targetId: string;
  vars: EnvVarInput[];
  gitConnected?: boolean;
}

export interface DeleteProviderEnvInput extends EnvVarScope {
  token: string;
  targetId: string;
  key: string;
}

export interface ProviderTargetStatusInput {
  token: string;
  targetId: string;
  vercelTeamId?: string;
  vercelTeamSlug?: string;
}

export interface ProviderRollbackInput extends ProviderTargetStatusInput {
  deployId: string;
}

export interface ProviderRollbackResult {
  deployId: string;
  status: string;
  holdsNewDeploys: boolean;
}

export interface ProviderTargetStatus {
  exists: boolean;
  state?: string;
  url?: string | null;
  metadata?: Record<string, unknown>;
}

export interface DeleteProviderTargetInput {
  token: string;
  targetId: string;
}

export interface DeleteProviderTargetResult {
  deleted: boolean;
}

export type ProviderDeployEnvironment = 'production' | 'preview';

export interface ProviderDeployEvent {
  id: string;
  status: string;
  createdAt: string;
  startedAt?: string | null;
  readyAt: string | null;
  commitSha: string | null;
  commitMessage: string | null;
  createdBy: string | null;
  trigger: string | null;
  deploymentUrl: string | null;
  environment: ProviderDeployEnvironment | null;
  pullRequestNumber: number | null;
  commitRef: string | null;
  inspectorUrl: string | null;
}

export interface ProviderLogEntry {
  timestamp: string;
  message: string;
  level: string;
}

export interface ProviderLogsInput extends ProviderTargetStatusInput {
  type?: string;
  startTime?: string;
  endTime?: string;
  renderOwnerId?: string;
}

export interface ProviderLogQuery extends ProviderTargetStatusInput {
  startTime?: string;
  endTime?: string;
  direction?: LogDirection;
  limit?: number;
  type?: string[];
  level?: string[];
  text?: string;
  instance?: string[];
  renderOwnerId?: string;
}

export interface ProviderLogPage {
  logs: DeploymentLogLine[];
  hasMore: boolean;
  next: DeploymentLogsWindow | null;
}

export interface AddProviderDomainInput extends ProviderTargetStatusInput {
  hostname: string;
  gitBranch?: string | null;
}

export interface ProviderDomainInput extends ProviderTargetStatusInput {
  hostname: string;
}

export interface ProviderDomainResult {
  hostname: string;
  apexDomain: string | null;
  verified: boolean;
  verification: DomainVerificationChallenge[];
  misconfigured: boolean | null;
}
export interface RuntimeEnvProviderClient {
  provider: EnvProvider;
  validateConnection(token: string): Promise<ProviderAccountSummary>;
  validateTeamAccess?(
    token: string,
    teamId: string,
  ): Promise<{ id: string; slug?: string; name?: string }>;
  listTargets(token: string): Promise<ProviderDeploymentTarget[]>;
  createTarget(
    input: CreateProviderTargetInput,
  ): Promise<ProviderDeploymentTarget>;
  upsertEnvironmentVariables(
    input: UpsertProviderEnvInput,
  ): Promise<ProviderProvisionResult>;
  deleteEnvironmentVariable(
    input: DeleteProviderEnvInput,
  ): Promise<{ key: string; status: 'removed' }>;
  getTargetStatus(
    input: ProviderTargetStatusInput,
  ): Promise<ProviderTargetStatus>;
  deleteTarget(
    input: DeleteProviderTargetInput,
  ): Promise<DeleteProviderTargetResult>;
  getDeployHistory?(
    input: ProviderTargetStatusInput,
  ): Promise<ProviderDeployEvent[]>;
  rollbackDeploy?(
    input: ProviderRollbackInput,
  ): Promise<ProviderRollbackResult>;
  resumeDeploys?(
    input: ProviderTargetStatusInput,
  ): Promise<{ deployId: string | null }>;
  getLogs?(input: ProviderLogsInput): Promise<ProviderLogEntry[]>;
  queryLogs?(input: ProviderLogQuery): Promise<ProviderLogPage>;

  addDomain?(input: AddProviderDomainInput): Promise<ProviderDomainResult>;
  listDomains?(
    input: ProviderTargetStatusInput,
  ): Promise<ProviderDomainResult[]>;
  verifyDomain?(input: ProviderDomainInput): Promise<ProviderDomainResult>;
  removeDomain?(input: ProviderDomainInput): Promise<{ removed: true }>;
}
