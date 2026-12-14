import { getGroups } from '@/features/groups/data';
import { getProjects } from '@/features/projects/data';

import type { ProvisionedProject, Team } from '../model/teams-types';

const PROJECT_PAGE_LIMIT = 100;

export const teamsRepository = {
  async list(): Promise<Team[]> {
    return getGroups();
  },

  async listProjects(teamId: string): Promise<ProvisionedProject[]> {
    const res = await getProjects(PROJECT_PAGE_LIMIT, { workspaceId: teamId });
    return res.items;
  },
};
