import type {
  DeliveryHow,
  ProjectIteration,
  ProjectIterationStatus,
} from '../qa-checklists/project-iterations.contracts';
import type { QaHeadStatus, QaVerdict } from './qa-runs.contracts';

export const QA_PROMOTION_MERGED_EVENT = 'qa.promotion.merged';

export const QA_PROMOTION_OVERRIDE_EVENT = 'qa.promotion.override_merged';

export interface QaPromotionChecklist {
  id: string;
  name: string;
  runId: string | null;
  verdict: QaVerdict | null;
  runStatus: 'open' | 'signed_off' | null;
  approvedForHead: boolean;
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

export interface QaPromotionStatus {
  qaBranch: string;
  targetBranch: string;
  headSha: string | null;
  scope: 'project' | 'unfiled';
  deliveryProject: { id: string; name: string } | null;
  run: QaPromotionRun | null;
  repositories: QaHeadStatus[];
  requirementsChanged: boolean;
  checklists: QaPromotionChecklist[];
  eligible: boolean;
  reasons: string[];
  pullRequest: QaPromotionPullRequestRef | null;
  canMerge: boolean;
  canOverride: boolean;
  repositoryDelivered: boolean;
  iterationDelivered: boolean;
  iteration: {
    id: string;
    number: number;
    status: ProjectIterationStatus;
    deliveredAt: string | null;
    versionLabel: string;
  } | null;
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
  how?: 'merged' | 'already_in_main';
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
