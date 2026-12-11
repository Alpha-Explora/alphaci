export type VisualSnapshotStatus = 'passed' | 'changed' | 'new';

export type VisualImageKind = 'baseline' | 'actual' | 'diff';

export type VisualInheritedFrom = 'uat';

export interface VisualSnapshotBaselineFacts {
  sha256: string;
  approvedByLogin: string | null;
  approvedAt: string;
  inheritedFrom: VisualInheritedFrom | null;
}

export interface VisualSnapshotFacts {
  name: string;
  status: VisualSnapshotStatus;
  baseline: VisualSnapshotBaselineFacts | null;
  hasActual: boolean;
  hasDiff: boolean;
  approved: boolean;
}

export interface VisualRunFacts {
  branch: string;
  runId: number;
  commitSha: string;
  reportedAt: string;
  browser: string;
  snapshots: VisualSnapshotFacts[];
}

export interface VisualApprovalInput {
  repoFullName: string;
  branch: string;
  runId: number;
  names: string[];
  approvedByUserId: string;
  approvedByLogin: string | null;
}

export interface VisualImageQuery {
  repoFullName: string;
  branch: string;
  kind: VisualImageKind;
  name: string;
  runId?: number;
}

export interface VisualRegressionPort {
  getRun(
    repoFullName: string,
    branch: string,
    runId?: number,
  ): Promise<VisualRunFacts | null>;

  readImage(query: VisualImageQuery): Promise<Buffer | null>;

  approve(input: VisualApprovalInput): Promise<string[]>;
}

export const VISUAL_REGRESSION_PORT = Symbol('VisualRegressionPort');
