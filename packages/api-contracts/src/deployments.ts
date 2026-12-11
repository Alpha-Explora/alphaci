export type DeploymentProvider = string;

export type DeploymentSlot = 'backend' | 'frontend' | 'standalone';

export type DeploymentHistoryStatus =
  | 'queued'
  | 'building'
  | 'ready'
  | 'failed'
  | 'canceled'
  | 'superseded'
  | 'unknown';

export type DeploymentHistoryMode = 'local_mock' | 'live' | 'unavailable';

export interface DeploymentHistoryItem {
  id: string;
  targetId: string;
  targetName: string;
  provider: DeploymentProvider;
  slot: DeploymentSlot;
  environment: string | null;
  branch: string | null;
  commitSha: string | null;
  commitMessage: string | null;
  createdBy: string | null;
  status: DeploymentHistoryStatus;
  createdAt: string;
  startedAt?: string | null;
  readyAt: string | null;
  trigger?: string | null;
  deploymentUrl: string | null;
  pullRequestNumber: number | null;
  inspectorUrl: string | null;
  dashboardUrl: string;
  consoleUrl: string;
}

export interface DeploymentHistoryResponse {
  enabled: boolean;
  mode: DeploymentHistoryMode;
  liveProvidersEnabled: boolean;
  deployments: DeploymentHistoryItem[];
  providerError: string | null;
}
