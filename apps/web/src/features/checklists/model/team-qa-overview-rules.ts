import type { RequirementsOverviewWire } from '@/shared/api/contracts';

import type { TeamQaOverview } from './team-qa-overview-types';

export function normalizeTeamQaOverview(
  wire: RequirementsOverviewWire,
): TeamQaOverview {
  return {
    projects: wire.groups.map((group) => ({
      deliveryProject: group.deliveryProject,
      requirements: group.requirements,
      latestRun: group.latestRun,
      counts: group.counts,
      promotion: group.promotion,
      viewerMembership: group.viewerMembership,
      iteration: group.iteration,
    })),
  };
}
