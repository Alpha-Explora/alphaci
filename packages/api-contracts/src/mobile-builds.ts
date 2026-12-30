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

export interface MobileBuildsResponse {
  framework: MobileFramework | null;
  setup: 'missing' | 'pull_request_open' | 'ready';
  setupPullRequestNumber: number | null;
  canSetUp: boolean;
  builds: MobileBuild[];
  latestRun: MobileBuildRun | null;
}

export interface MobileBuildDownloadResponse {
  url: string;
}

export interface SetupMobileBuildsResponse {
  pullRequestNumber: number;
}
