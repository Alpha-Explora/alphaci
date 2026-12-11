export type VisualBranch = 'uat' | 'main';

export type VisualSnapshotStatus = 'passed' | 'changed' | 'new';

export interface VisualSnapshot {
  name: string;
  status: VisualSnapshotStatus;
  baselineUrl: string | null;
  actualUrl: string | null;
  diffUrl: string | null;
  baselineApprovedBy: string | null;
  baselineApprovedAt: string | null;
  inheritedFrom: 'uat' | null;
  approved: boolean;
}

export type VisualChecksResponse =
  | {
      branch: VisualBranch;
      runId: number;
      commitSha: string;
      reportedAt: string;
      browser: string;
      canApprove: boolean;
      snapshots: VisualSnapshot[];
    }
  | {
      branch: VisualBranch;
      runId: null;
      canApprove: boolean;
      snapshots: [];
    };

export interface VisualApproveInput {
  branch: VisualBranch;
  runId: number;
  names: string[];
}

export interface VisualApproveResponse {
  approved: string[];
}
