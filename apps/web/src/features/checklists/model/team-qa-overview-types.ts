export type {
  TeamQaDefectCounts,
  TeamQaIteration,
  TeamQaLatestRun,
  TeamQaMembership,
  TeamQaProjectCounts,
  TeamQaPromotion,
  TeamQaRequirementSummary,
  TeamQaVerificationCounts,
} from '@/shared/api/contracts';

import type {
  TeamQaIteration,
  TeamQaLatestRun,
  TeamQaMembership,
  TeamQaProjectCounts,
  TeamQaPromotion,
  TeamQaRequirementSummary,
} from '@/shared/api/contracts';

export interface TeamQaProject {
  deliveryProject: { id: string; name: string };
  requirements: TeamQaRequirementSummary[];
  latestRun: TeamQaLatestRun | null;
  counts: TeamQaProjectCounts;
  promotion: TeamQaPromotion | null;
  viewerMembership: TeamQaMembership | null;
  iteration: TeamQaIteration | null;
}

export interface TeamQaOverview {
  projects: TeamQaProject[];
}
