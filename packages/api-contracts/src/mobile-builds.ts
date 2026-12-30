export type MobileFramework = 'expo' | 'react-native';

export type MobileBuildBranch = 'dev' | 'uat' | 'main';

export interface MobileBuild {
  branch: MobileBuildBranch;
  versionName: string;
  versionCode: number;
  assetId: number;
  sizeBytes: number;
  publishedAt: string;
}

export interface MobileBuildRun {
  branch: MobileBuildBranch;
  status: 'running' | 'passed' | 'failed' | 'cancelled';
  startedAt: string;
  finishedAt: string | null;
}

export interface MobileApp {
  path: string;
  framework: MobileFramework;
  problems: string[];
}

export interface MobileBuildsResponse {
  framework: MobileFramework | null;
  setup: 'missing' | 'pull_request_open' | 'ready';
  setupPullRequestNumber: number | null;
  canSetUp: boolean;
  apps: MobileApp[];
  otherWorkflows: string[];
  builds: MobileBuild[];
  latestRun: MobileBuildRun | null;
}

export interface MobileBuildDownloadResponse {
  url: string;
}

export interface SetupMobileBuildsRequest {
  appPath?: string;
}

export interface SetupMobileBuildsResponse {
  pullRequestNumber: number;
}
