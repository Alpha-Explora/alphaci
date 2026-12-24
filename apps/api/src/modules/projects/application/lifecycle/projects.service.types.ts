import type { ProjectAuditCategory } from '@alphaci/api-contracts';

export type {
  CreateProjectResponse,
  DisconnectProjectResponse,
  ProjectAuditEvent as ProjectAuditEventItem,
  ProjectAuditEventsResponse,
  ProjectGithubSyncStatus,
  ProjectOverviewHealthStatus,
  ProjectOverviewResponse,
  ProjectSyncSnapshotResponse,
  ProvisionedProject,
  ProvisionedProjectsResponse,
  SetupProjectResponse,
  WorkflowSettings,
  WorkflowSettingsPreviewRequest,
  WorkflowSettingsPreviewResponse,
  WorkflowSettingsResponse,
  WorkflowUpdatePullRequestResponse,
} from '@alphaci/api-contracts';

export type { DeploymentProvisioningResult } from '#kernel/ports/deployment-runtime.port';

export interface SyncProjectsResponse {
  orphaned: number;
  reachable: number;
  total: number;
}

export interface ReconcileDeletedReposResult {
  total: number;
  checked: number;
  deleted: number;
  skipped: number;
  outOfScope: number;
}

export interface ProjectAuditEventsOptions {
  limit?: number;
  before?: string;
  category?: ProjectAuditCategory;
  actorId?: string;
  repositoryId?: string;
  since?: string;
  search?: string;
}
