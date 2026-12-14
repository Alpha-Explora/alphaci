// The project HTTP shapes are defined once in @alphaci/api-contracts, which the
// web app imports too, and re-exported here. Keep this file free of runtime imports.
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
  /** Total tracked projects fetched for this reconciliation pass. */
  total: number;
  /** Rows actually checked against GitHub — `total` minus `outOfScope`. */
  checked: number;
  /** Rows hard-deleted after a confirmed 404 from GitHub. */
  deleted: number;
  /** Rows left untouched because the GitHub check was inconclusive
   *  (401/403/5xx/network error) — never treated as "confirmed gone". */
  skipped: number;
  /** Rows never checked at all because their repo doesn't belong to the
   *  enforced org — the org-scoped installation token can't reliably tell
   *  "deleted" apart from "not accessible to this token" for those repos
   *  (e.g. projects added via the "import an existing repo" flow, which can
   *  point at a personal account or a different org). See the method doc
   *  on reconcileDeletedRepos() for the full reasoning. */
  outOfScope: number;
}

export interface ProjectAuditEventsOptions {
  limit?: number;
  before?: string;
}

// ─── GitHub Contents API response ────────────────────────────────────────────
