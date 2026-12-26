import type {
  DeploymentHistoryStatus,
  DeploymentProvider,
  DeploymentSlot,
} from './deployments.js';

export type PreviewSurface = 'page' | 'logs';

export type ProjectBranchPreviewStatus =
  DeploymentHistoryStatus | 'not_deployed' | 'suspended';

export type DeploymentSuspension = 'billing' | 'user' | 'other';

export interface ProjectPreviewDeploy {
  id: string;
  status: DeploymentHistoryStatus;
  commitSha: string | null;
  commitMessage: string | null;
  trigger: string | null;
  createdAt: string;
  startedAt: string | null;
  readyAt: string | null;
}

export interface ProjectBranchPreview {
  branch: string;
  isProduction: boolean;
  deploymentId: string | null;
  targetId: string;
  targetName: string;
  provider: DeploymentProvider;
  slot: DeploymentSlot | null;
  surface: PreviewSurface;
  providerLabel: string;
  logsAvailable: boolean;
  logWindow: { startTime: string; endTime: string | null } | null;
  status: ProjectBranchPreviewStatus;
  suspendedBy: DeploymentSuspension | null;
  commitSha: string | null;
  commitMessage: string | null;
  pullRequestNumber: number | null;
  createdBy: string | null;
  trigger: string | null;
  previewUrl: string | null;
  deploymentUrl: string | null;
  inspectorUrl: string | null;
  createdAt: string | null;
  startedAt: string | null;
  readyAt: string | null;
  recentDeploys: ProjectPreviewDeploy[];
  embeddable: boolean | null;
  embedBlockedReason: string | null;
}

export interface ProjectPreviewsResponse {
  enabled: boolean;
  liveProvidersEnabled: boolean;
  branches: ProjectBranchPreview[];
  providerError: string | null;
}
