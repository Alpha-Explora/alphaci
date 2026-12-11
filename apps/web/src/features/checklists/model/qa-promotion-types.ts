import type { IterationRef } from './iteration-types';
import type { HeadStatus } from './project-run-types';
import type { QaRunStatus, QaVerdict } from './qa-run-types';

export interface QaPromotionChecklistWire {
  id?: unknown;
  name?: unknown;
  runId?: unknown;
  verdict?: unknown;
  runStatus?: unknown;
  approvedForHead?: unknown;
}

export interface QaPromotionPullRequestWire {
  number?: unknown;
  url?: unknown;
  headSha?: unknown;
}

export interface QaPromotionStatusWire {
  qaBranch?: unknown;
  targetBranch?: unknown;
  headSha?: unknown;
  checklists?: unknown;
  eligible?: unknown;
  reasons?: unknown;
  pullRequest?: unknown;
  canMerge?: unknown;
  canOverride?: unknown;
  scope?: unknown;
  deliveryProject?: unknown;
  run?: unknown;
  repositories?: unknown;
  requirementsChanged?: unknown;
  repositoryDelivered?: unknown;
  iterationDelivered?: unknown;
  iteration?: unknown;
}

export interface QaPromotionMergeWire {
  merged?: unknown;
  sha?: unknown;
  message?: unknown;
  pullRequest?: unknown;
  how?: unknown;
}

export interface QaPromotionChecklist {
  id: string;
  name: string;
  runId: string | null;
  verdict: QaVerdict | null;
  runStatus: QaRunStatus | null;
  approvedForHead: boolean;
}

export interface QaPromotionPullRequest {
  number: number;
  url: string;
  headSha: string | null;
}

export type QaPromotionScope = 'project' | 'unfiled';

export interface QaPromotionRun {
  id: string;
  verdict: QaVerdict | null;
  signedAt: string | null;
  stale: boolean;
}

export interface QaPromotionStatus {
  qaBranch: string;
  targetBranch: string;
  headSha: string | null;
  checklists: QaPromotionChecklist[];
  eligible: boolean;
  reasons: string[];
  pullRequest: QaPromotionPullRequest | null;
  canMerge: boolean;
  canOverride: boolean;
  scope: QaPromotionScope | null;
  deliveryProject: { id: string; name: string } | null;
  run: QaPromotionRun | null;
  repositories: HeadStatus[];
  requirementsChanged: boolean;
  repositoryDelivered: boolean | null;
  iterationDelivered: boolean;
  iteration: QaPromotionIteration | null;
}

export interface QaPromotionIteration extends IterationRef {
  deliveredAt: string | null;
}

export interface QaPromotionMergeResult {
  merged: boolean;
  sha: string | null;
  message: string;
  pullRequest: { number: number; url: string } | null;
  alreadyInMain: boolean;
}

export type QaPromotionMergeErrorKind =
  | 'blocked'
  | 'moved'
  | 'reauth'
  | 'project_required'
  | 'delivered'
  | 'no_repositories'
  | 'forbidden'
  | 'not_found'
  | 'failed';

export interface QaPromotionMergeError {
  kind: QaPromotionMergeErrorKind;
  message: string;
  reasons: string[];
  signIn: boolean;
}
