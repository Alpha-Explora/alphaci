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

const HISTORY_LIMIT = 25;
const PROJECTS_LIMIT = 25;
const ACTIVITY_LIMIT = 4;

export interface WorkspaceOverview {
  group: GroupSummary | null;
  portfolio: DeliveryPortfolioNode[];
  assignments: MyAssignedRepository[];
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

  async recentRuns(workspaceId: string | null): Promise<RunGroup[]> {
    const res = await getRuns(undefined, { workspaceId });
    return res.runs;
  },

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

  projectFolders(groupId: string): Promise<ProjectFoldersSnapshot> {
    return projectFoldersRepository.list(groupId);
  },

  teamQaOverview(workspaceId: string): Promise<TeamQaOverview> {
    return requirementsRepository.teamOverview(workspaceId);
  },

  async completeOnboarding(): Promise<void> {
    await completeOnboarding();
  },
};
