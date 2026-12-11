import type { QaRunStatus, QaVerdict } from './qa-run-types';
import type { ProgressCounts, RequirementKind } from './requirement-types';

export interface TeamQaVerificationCounts {
  pending: number;
  passed: number;
  failed: number;
  blocked: number;
  returned_to_dev: number;
}

export interface TeamQaRequirementSummary {
  id: string;
  kind: RequirementKind;
  name: string;
  itemCount: number;
  progressCounts: ProgressCounts;
  verification: TeamQaVerificationCounts | null;
  latestRunStatus: QaRunStatus | null;
  archivedAt: string | null;
}

export interface TeamQaLatestRun {
  id: string;
  status: QaRunStatus;
  createdAt: string | null;
  verdict: QaVerdict | null;
  signedOffAt: string | null;
  signedOffBy: string | null;
}

export interface TeamQaDefectCounts {
  blocker: number;
  major: number;
  minor: number;
  unrated: number;
}

export interface TeamQaProjectCounts {
  readyForQa: number | null;
  openDefects: TeamQaDefectCounts | null;
  members: { developer: number; qa: number } | null;
}

export interface TeamQaPromotion {
  mergedRepositories: number;
  totalRepositories: number;
  lastMergedAt: string | null;
}

export interface TeamQaIteration {
  number: number;
  status: 'active' | 'delivered';
  deliveredAt: string | null;
}

export type TeamQaMembership = 'developer' | 'qa';

export interface TeamQaProject {
  deliveryProject: { id: string; name: string };
  requirements: TeamQaRequirementSummary[];
  latestRun: TeamQaLatestRun | null;
  counts: TeamQaProjectCounts;
  promotion: TeamQaPromotion | null;
  viewerMembership: TeamQaMembership | null;
  iteration: TeamQaIteration | null;
}

export interface TeamQaOverviewSupport {
  latestRun: boolean;
  counts: boolean;
  promotion: boolean;
  viewerMembership: boolean;
}

export interface TeamQaOverview {
  projects: TeamQaProject[];
  supports: TeamQaOverviewSupport;
}
