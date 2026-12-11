import type {
  DeploymentProvisioningRequest,
  DeploymentProvisioningResult,
} from './deployment-provisioning.js';
import type { OnpremAssignmentRequestConfig } from './onprem.js';
import type { DeploymentTargetSummary } from './deployment-targets.js';
import type { EnvVarMetadata } from './env-vars.js';
import type {
  GenerateWorkflowRequest,
  WorkflowFileMetadata,
  WorkflowHistoryEntry,
} from './workflows.js';

/**
 * Provisioned projects: one repository ALPHACI set up, its overview page,
 * and its audit trail and commits.
 *
 * GET /projects returns ProvisionedProjectsResponse, POST /projects
 * CreateProjectResponse, POST /projects/setup SetupProjectResponse, DELETE
 * /projects/:id DisconnectProjectResponse, GET /projects/:id/overview
 * ProjectOverviewResponse, POST /projects/:id/sync
 * ProjectSyncSnapshotResponse, GET /projects/:id/audit
 * ProjectAuditEventsResponse and GET /projects/:id/commits
 * ProjectCommitsResponse.
 */

export type ProvisionedProjectStatus =
  'provisioning' | 'provisioned' | 'failed' | 'orphaned';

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
  /**
   * Owning workspace. For a hierarchy-managed repository this is the group
   * (Team) id; the Projects screen groups the list by it.
   */
  workspaceId?: string | null;
  /**
   * Viewer-relative: true only when the caller created the project, not
   * merely sees it as an admin or manager. Set by GET /projects only.
   */
  isOwner?: boolean | undefined;
}

export interface ProvisionedProjectsResponse {
  items: ProvisionedProject[];
}

export interface CreateProjectResponse {
  hostAssignmentError?: string;
  /** Set when releases from this repository cannot be signed yet; says what to configure. */
  releaseSigningWarning?: string;
  hostAssignments?: Array<{
    environmentId: string;
    status: 'assigned' | 'failed';
    assignmentId?: string;
    message?: string;
    /**
     * Two-repository projects only: the row the environment belongs to (`id`
     * or `secondaryProjectId`) and the slot that repository deploys.
     */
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
  /** Branches provisioning created, so the client shows what happened. */
  branchesCreated: string[];
  additionalWorkflowPaths?: string[];
  secondaryRepoFullName?: string;
  secondaryRepoUrl?: string;
  /** Two-repository projects: the frontend repository's project id. */
  secondaryProjectId?: string;
  /** Two-repository projects: why the frontend repository is missing. */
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

/**
 * A completed disconnect. Only ever a success: when the GitHub half fails,
 * the project is kept and the request fails with 409 and the reason.
 */
export interface DisconnectProjectResponse {
  ok: true;
  githubRepoDeleted: boolean;
  /** Live Render/Vercel resources deleted; present only when requested. */
  providerResourcesDeleted?: number;
  /**
   * Present only when requested: true if a SonarCloud project was deleted,
   * false if there was none in the managed organization.
   */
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
  /**
   * The hierarchy.repositories id this project is linked to, or null.
   * Developer assignments hang off that id, so null means the project has no
   * assignment surface (a personal-workspace project, or one created before
   * the link existed).
   */
  hierarchyRepositoryId: string | null;
}

export interface ProjectSyncSnapshotResponse {
  snapshot: ProjectDashboardSnapshot;
  overview: ProjectOverviewResponse;
}

export interface ProjectAuditEvent {
  id: string;
  eventCode: string;
  message: string;
  actorUserId: string | null;
  /** The actor's GitHub login; null for a system event or an unknown user. */
  actorLogin: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
  /**
   * `project`: recorded against the Project this repository is filed under,
   * and shown on each of its repositories. `github`: activity read from
   * GitHub (pushes, pull requests, branches, tags).
   */
  scope: 'repository' | 'project' | 'github';
}

/**
 * How fresh the GitHub activity in an audit page is. `stale`: GitHub was too
 * slow for this request and the sync continues in the background. `failed`:
 * GitHub could not be read. Either way the stored events were returned.
 * `syncedAt` is the last successful sync, or null.
 */
export interface ProjectGithubSyncStatus {
  status: 'ok' | 'stale' | 'failed';
  syncedAt: string | null;
}

/** Newest first. */
export interface ProjectAuditEventsResponse {
  enabled: boolean;
  items: ProjectAuditEvent[];
  /** Pass as `?before=` for the next (older) page; null on the last page. */
  next: string | null;
  /** Present on the first page while audit recording is on. */
  githubSync?: ProjectGithubSyncStatus;
}

/** One commit on a branch, newest first. */
export interface ProjectCommit {
  sha: string;
  shortSha: string;
  /** The first line of the commit message. */
  message: string;
  authorLogin: string | null;
  authorName: string;
  authoredAt: string;
  url: string;
  /** The pull request the message names; null for a direct push. */
  pullRequestNumber: number | null;
}

export interface ProjectCommitsResponse {
  /** The branch these commits are on. */
  branch: string;
  /** dev, uat and main first (when visible), then the rest alphabetically; at most 20. */
  branches: string[];
  items: ProjectCommit[];
  /** Opaque cursor for `?before=`; null on the last page. */
  next: string | null;
}

/** One environment of a project: `slug` is lowercase words joined by hyphens. */
export interface AddProjectEnvironmentRequest {
  slug: string;
  displayName: string;
  sourceBranch: string;
  role: 'production' | 'non_production';
}

/** An environment created with the project, optionally on an on-prem machine. */
export interface CreateProjectEnvironmentRequest extends AddProjectEnvironmentRequest {
  hostAssignment?: {
    /** Omitted: the workspace's only connected machine. */
    machineId?: string;
    requestId: string;
    config: OnpremAssignmentRequestConfig;
  };
}

/** One repository of a two-repository or microservices project. */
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

/** Body of POST /projects: a new repository with its workflows. */
export interface CreateProjectRequest {
  repoName: string;
  visibility: 'private' | 'public';
  ownerType?: 'personal' | 'organization';
  installationId?: number;
  /**
   * `standalone`, `mono`, `monorepo`, `multi`, `multi-repo` or
   * `microservices`: catalog ids and canonical ids are both accepted, and
   * anything else is a 400.
   */
  repoShape?: string;
  projectTypeId: string;
  workflowRecipeId?: string;
  serviceName: string;
  servicePath?: string;
  nodeVersion?: string;
  coverageThreshold?: number;
  /** Project options switched on or off, by option key. */
  tests?: Partial<Record<string, boolean>>;
  outputFileName?: string;
  microservicesConfig?: MicroservicesConfig;
  multiRepoConfig?: MicroservicesConfig;
  /**
   * The project's ordered environments. Omit it to create the project on the
   * fixed dev, uat, main branch path.
   */
  environments?: CreateProjectEnvironmentRequest[];
  deploymentProvisioning?: DeploymentProvisioningRequest;
  /** The team to create the project in. */
  workspaceId?: string;
  /** The team Project the new repository joins; it must belong to `workspaceId`. */
  deliveryProjectId?: string;
  /**
   * Names the Project created for the repository: trimmed, 1 to 80
   * characters. Not sent with `deliveryProjectId`; a duplicate in the team is
   * a 409 PROJECT_NAME_TAKEN.
   */
  projectName?: string;
}

/** Body of POST /projects/setup: workflows for a repository that exists. */
export interface SetupProjectRequest extends GenerateWorkflowRequest {
  repoFullName: string;
  outputFileName?: string;
  deploymentProvisioning?: DeploymentProvisioningRequest;
  workspaceId?: string;
  deliveryProjectId?: string;
  projectName?: string;
}

/**
 * Body of DELETE /projects/:id. Each deletion is opt-in and owner or admin
 * only; when one fails the project is kept and the request fails with 409.
 */
export interface DisconnectProjectRequest {
  deleteGithubRepo?: boolean;
  /** Required with `deleteGithubRepo`: the repository's full name, re-checked by the server. */
  confirmRepoName?: string;
  /** Also delete the live Render/Vercel resources behind the project's targets. */
  deleteProviderResources?: boolean;
  /** Also delete the project's SonarCloud project. */
  deleteSonarProject?: boolean;
}
