import { completeOnboarding } from '@/features/auth/session/data';
import { requirementsRepository } from '@/features/checklists/data';
import { projectFoldersRepository } from '@/features/teams/project-folders/data';
import {
  getDeliveryProjectRepositories,
  getGroupActivity,
  getGroupSystems,
  getMyAssignedRepositories,
  getMyGroups,
  getSystemDeliveryProjects,
} from '@/features/groups/data';
import { getWorkflowHistory } from '@/features/workflows/data';
import { getProjects } from '@/features/projects/data';
import { getRuns } from '@/features/runs/data';
import { isGroupManagerRole } from '@/features/groups';

import type {
  DeliveryPortfolioNode,
  GroupActivityItem,
  GroupSummary,
  MyAssignedRepository,
  ProjectFoldersSnapshot,
  ProvisionedProject,
  RunGroup,
  TeamQaOverview,
  WorkflowHistoryItem,
} from '../model/home-types';

/* The only place in this domain that performs I/O. View-models call these;
 * views never do. */

/** Matches the window the dashboard has always requested. */
const HISTORY_LIMIT = 25;
const PROJECTS_LIMIT = 25;
const ACTIVITY_LIMIT = 4;

/** Everything the workspace overview needs, assembled in one call. */
export interface WorkspaceOverview {
  /** The selected group, or null when the selection matches none. */
  group: GroupSummary | null;
  portfolio: DeliveryPortfolioNode[];
  assignments: MyAssignedRepository[];
  /** Empty unless the caller manages the group — activity is lead-only. */
  activity: GroupActivityItem[];
}

export const homeRepository = {
  async workflowHistory(): Promise<WorkflowHistoryItem[]> {
    const res = await getWorkflowHistory(HISTORY_LIMIT);
    return res.items;
  },

  async projects(workspaceId: string | null): Promise<ProvisionedProject[]> {
    const res = await getProjects(PROJECTS_LIMIT, { workspaceId });
    return res.items;
  },

  /** Runs of the projects the caller can see in the selected team. */
  async recentRuns(workspaceId: string | null): Promise<RunGroup[]> {
    const res = await getRuns(undefined, { workspaceId });
    return res.runs;
  },

  /**
   * The workspace overview, resolved in one place.
   *
   * This is a four-level walk — groups, then systems, then delivery projects,
   * then repositories — and it used to sit in the page interleaved with
   * setState calls, so the fan-out and the rendering were the same code. The
   * shape it returns is what the view actually needs; assembling it is I/O, so
   * it belongs here.
   */
  async workspaceOverview(
    selectedWorkspaceId: string | null,
  ): Promise<WorkspaceOverview> {
    const [groupsResponse, assignmentsResponse] = await Promise.all([
      getMyGroups(),
      getMyAssignedRepositories(),
    ]);

    const group =
      groupsResponse.items.find((item) => item.id === selectedWorkspaceId) ??
      null;

    // With a group resolved, scope assignments to it. Without one, fall back to
    // the raw selection so a stale id still narrows rather than showing all.
    const assignments = group
      ? assignmentsResponse.items.filter(
          (assignment) => assignment.groupId === group.id,
        )
      : assignmentsResponse.items.filter(
          (assignment) =>
            !selectedWorkspaceId || assignment.groupId === selectedWorkspaceId,
        );

    if (!group) {
      return { group: null, portfolio: [], assignments, activity: [] };
    }

    const systems = await getGroupSystems(group.id);
    const portfolio = await Promise.all(
      systems.map(async (system) => {
        const deliveryProjects = await getSystemDeliveryProjects(system.id);
        const withRepositories = await Promise.all(
          deliveryProjects.map(async (deliveryProject) => ({
            ...deliveryProject,
            repositories: await getDeliveryProjectRepositories(
              deliveryProject.id,
            ),
          })),
        );
        return { system, deliveryProjects: withRepositories };
      }),
    );

    const activity = isGroupManagerRole(group.role)
      ? (await getGroupActivity(group.id, { limit: ACTIVITY_LIMIT })).items
      : [];

    return { group, portfolio, assignments, activity };
  },

  /** The team's Projects with their repositories, Feature counts and create flags, in one call. */
  projectFolders(groupId: string): Promise<ProjectFoldersSnapshot> {
    return projectFoldersRepository.list(groupId);
  },

  /**
   * The team's QA overview: every Project's requirements, newest run, counts,
   * promotion and the caller's own membership. Capability-gated: only a
   * layout with the QA capability on asks for it.
   */
  teamQaOverview(workspaceId: string): Promise<TeamQaOverview> {
    return requirementsRepository.teamOverview(workspaceId);
  },

  async completeOnboarding(): Promise<void> {
    await completeOnboarding();
  },
};
