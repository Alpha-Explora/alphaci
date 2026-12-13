import type { IterationRef } from './iteration-types';
import type { HeadStatus } from './project-run-types';
import type { QaVerdict } from './qa-run-types';

export interface QaPromotionPullRequest {
  number: number;
  url: string;
  headSha: string;
}

export type QaPromotionScope = 'project' | 'unfiled';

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
  eligible: boolean;
  reasons: string[];
  pullRequest: QaPromotionPullRequest | null;
  canMerge: boolean;
  canOverride: boolean;
  scope: QaPromotionScope;
  deliveryProject: { id: string; name: string } | null;
  run: QaPromotionRun | null;
  repositories: HeadStatus[];
  requirementsChanged: boolean;
  repositoryDelivered: boolean;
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
