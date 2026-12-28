import type {
  DeploymentProvisioningRequest,
  DeploymentProvisioningResult,
} from './deployment-provisioning.js';
import type { OnpremAssignmentRequestConfig } from './onprem.js';
import type { AppRole } from './session.js';
import type { DeploymentTargetSummary } from './deployment-targets.js';
import type { EnvVarMetadata } from './env-vars.js';
import type {
  GenerateWorkflowRequest,
  WorkflowFileMetadata,
  WorkflowHistoryEntry,
} from './workflows.js';

export type ProvisionedProjectStatus =
  'connected' | 'provisioning' | 'provisioned' | 'failed' | 'orphaned';

export interface ProvisionedProject {
  id: string;
  repoFullName: string;
  templateId: string;
  serviceName: string;
  workflowPath: string;
  workflowFiles?: WorkflowFileMetadata[] | null;
  status: ProvisionedProjectStatus;
  githubCommitSha: string | null;
  githubCommitUrl: string | null;
  failureReason: string | null;
  repoUrl?: string | null;
  visibility?: string | null;
  repoShape?: string | null;
  projectTypeId?: string | null;
  workflowRecipeId?: string | null;
  projectOptions?: Record<string, unknown> | null;
  workspaceId?: string | null;
  isOwner?: boolean | undefined;
  healthProblems?: string[];
}

export interface ProvisionedProjectsResponse {
  items: ProvisionedProject[];
}

export interface CreateProjectResponse {
  hostAssignmentError?: string;
  releaseSigningWarning?: string;
  hostAssignments?: Array<{
    environmentId: string;
    status: 'assigned' | 'failed';
    assignmentId?: string;
    message?: string;
    projectId?: string;
    slot?: 'backend' | 'frontend';
  }>;
  id: string;
  repoFullName: string;
  repoUrl: string;
  status: 'provisioned';
  workflowPath: string;
  workflowFiles: WorkflowFileMetadata[];
  githubCommitSha: string;
  githubCommitUrl: string | null;
  projectTypeId: string;
  workflowRecipeId: string;
  branchesCreated: string[];
  additionalWorkflowPaths?: string[];
  secondaryRepoFullName?: string;
  secondaryRepoUrl?: string;
  secondaryProjectId?: string;
  secondaryRepoError?: string;
  deploymentProvisioning: DeploymentProvisioningResult;
}

export interface SetupProjectResponse {
  id: string;
  repoFullName: string;
  status: 'provisioned';
  workflowPath: string;
  workflowFiles: WorkflowFileMetadata[];
  githubCommitSha: string;
  githubCommitUrl: string | null;
  deploymentProvisioning: DeploymentProvisioningResult;
}

export interface DisconnectProjectResponse {
  ok: true;
  githubRepoDeleted: boolean;
  providerResourcesDeleted?: number;
  sonarProjectDeleted?: boolean;
}

export type ProjectOverviewHealthStatus = 'ok' | 'warning' | 'error';

export interface ProjectDashboardSnapshotFinding {
  code: string;
  severity: ProjectOverviewHealthStatus;
  message: string;
  source: 'local_snapshot';
}

export interface ProjectDashboardSnapshot {
  id: string;
  projectId: string;
  status: ProjectOverviewHealthStatus;
  summary: Record<string, unknown>;
  findings: ProjectDashboardSnapshotFinding[];
  startedAt: string;
  completedAt: string;
  createdBy: string | null;
  createdAt: string;
}

export interface ProjectOverviewResponse {
  project: ProvisionedProject & {
    createdAt: string;
    updatedAt: string;
  };
  workflow: {
    path: string;
    files: WorkflowFileMetadata[];
    stageCount: number;
    history: WorkflowHistoryEntry[];
  };
  deploymentTargets: {
    items: DeploymentTargetSummary[];
    count: number;
  };
  environment: {
    items: EnvVarMetadata[];
    count: number;
    failedCount: number;
  };
  ciAuth: {
    status: 'active' | 'revoked' | 'missing';
    tokenPresent: boolean;
    tokenPrefix: string | null;
    createdAt: string | null;
    updatedAt: string | null;
    revokedAt: string | null;
  };
  health: {
    summary: ProjectOverviewHealthStatus;
    checks: Array<{
      key: string;
      label: string;
      status: ProjectOverviewHealthStatus;
      message: string;
    }>;
  };
  syncSnapshot: {
    enabled: boolean;
    mode: 'local_snapshot';
    latest: ProjectDashboardSnapshot | null;
  };
  capabilities: {
    envProvisioning: boolean;
    workflowSettings: boolean;
    syncSnapshots: boolean;
    ciRunTracking: boolean;
    deploymentHistory: boolean;
    driftDetection: boolean;
  };
  hierarchyRepositoryId: string | null;
  repositoryArchived: boolean;
}

export interface ProjectSyncSnapshotResponse {
  snapshot: ProjectDashboardSnapshot;
  overview: ProjectOverviewResponse;
}

export type ProjectAuditCategory =
  'stories' | 'qa' | 'release' | 'code' | 'settings';

export interface ProjectAuditPerson {
  id: string;
  login: string;
  avatarUrl: string | null;
  role: AppRole;
}

export interface ProjectAuditRepository {
  id: string;
  name: string;
}

export interface ProjectAuditEvent {
  id: string;
  eventCode: string;
  message: string;
  actorUserId: string | null;
  actorLogin: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
  scope: 'repository' | 'project' | 'github';
  subject?: string | null;
  repository?: string | null;
}

export interface ProjectGithubSyncStatus {
  status: 'ok' | 'stale' | 'failed';
  syncedAt: string | null;
}

export interface ProjectAuditEventsResponse {
  enabled: boolean;
  items: ProjectAuditEvent[];
  next: string | null;
  people?: ProjectAuditPerson[];
  repositories?: ProjectAuditRepository[];
  githubSync?: ProjectGithubSyncStatus;
}

export interface ProjectCommit {
  sha: string;
  shortSha: string;
  message: string;
  authorLogin: string | null;
  authorName: string;
  authoredAt: string;
  url: string;
  pullRequestNumber: number | null;
}

export interface ProjectCommitsResponse {
  branch: string;
  branches: string[];
  items: ProjectCommit[];
  next: string | null;
}

export interface AddProjectEnvironmentRequest {
  slug: string;
  displayName: string;
  sourceBranch: string;
  role: 'production' | 'non_production';
}

export interface CreateProjectEnvironmentRequest extends AddProjectEnvironmentRequest {
  hostAssignment?: {
    machineId?: string;
    requestId: string;
    config: OnpremAssignmentRequestConfig;
  };
}

export interface MicroserviceSlotConfig {
  projectTypeId: string;
  workflowRecipeId?: string;
  serviceName: string;
  servicePath?: string;
}

export interface MicroservicesConfig {
  backend: MicroserviceSlotConfig;
  frontend: MicroserviceSlotConfig;
}

export interface CreateProjectRequest {
  repoName: string;
  visibility: 'private' | 'public';
  ownerType?: 'personal' | 'organization';
  installationId?: number;
  repoShape?: string;
  projectTypeId: string;
  workflowRecipeId?: string;
  serviceName: string;
  servicePath?: string;
  nodeVersion?: string;
  coverageThreshold?: number;
  tests?: Partial<Record<string, boolean>>;
  outputFileName?: string;
  microservicesConfig?: MicroservicesConfig;
  multiRepoConfig?: MicroservicesConfig;
  environments?: CreateProjectEnvironmentRequest[];
  deploymentProvisioning?: DeploymentProvisioningRequest;
  workspaceId?: string;
  deliveryProjectId?: string;
  projectName?: string;
}

export interface SetupProjectRequest extends GenerateWorkflowRequest {
  repoFullName: string;
  outputFileName?: string;
  deploymentProvisioning?: DeploymentProvisioningRequest;
  workspaceId?: string;
  deliveryProjectId?: string;
  projectName?: string;
}

export interface DisconnectProjectRequest {
  deleteGithubRepo?: boolean;
  confirmRepoName?: string;
  deleteProviderResources?: boolean;
  deleteSonarProject?: boolean;
}
