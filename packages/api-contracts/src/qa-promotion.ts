import type {
  DeliveryHow,
  ProjectIteration,
  ProjectIterationStatus,
} from './qa-iterations.js';

export type QaVerdict = 'APPROVED' | 'REJECTED' | 'CONDITIONAL';

export interface QaHeadStatus {
  projectId: string;
  repoFullName: string;
  runSha: string | null;
  currentSha: string | null;
  moved: boolean;
}

export interface QaPromotionPullRequestRef {
  number: number;
  url: string;
  headSha: string;
}

export interface QaPromotionRun {
  id: string;
  verdict: QaVerdict;
  signedAt: string;
  stale: boolean;
}

export interface QaPromotionIteration {
  id: string;
  number: number;
  status: ProjectIterationStatus;
  deliveredAt: string | null;
  versionLabel: string;
}

export interface QaPromotionStatus {
  qaBranch: string;
  targetBranch: string;
  headSha: string | null;
  scope: 'project' | 'unfiled';
  deliveryProject: { id: string; name: string } | null;
  run: QaPromotionRun | null;
  repositories: QaHeadStatus[];
  requirementsChanged: boolean;
  eligible: boolean;
  reasons: string[];
  pullRequest: QaPromotionPullRequestRef | null;
  canMerge: boolean;
  canOverride: boolean;
  repositoryDelivered: boolean;
  iterationDelivered: boolean;
  iteration: QaPromotionIteration | null;
  reasonCodes: string[];
}

export interface QaPromotionMergePullRequestRef {
  number: number;
  url: string;
}

export interface QaPromotionMergeResult {
  merged: boolean;
  sha: string | null;
  message: string;
  pullRequest: QaPromotionMergePullRequestRef | null;
  how: DeliveryHow | null;
}

export interface QaPromotionMergeAllRepositoryResult {
  projectId: string;
  repoFullName: string;
  merged: boolean;
  how: DeliveryHow | null;
  message: string | null;
}

export interface QaPromotionMergeAllResult {
  repositories: QaPromotionMergeAllRepositoryResult[];
  delivered: boolean;
  iteration: ProjectIteration;
}
