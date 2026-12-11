import { getGroups } from '@/features/groups/data';
import { getMyWorkspaces as requestMyWorkspaces } from '@/features/workspace/selection/data/workspaces-api';
import type { WorkspacesMeResponse } from '../model/workspace-types';

export function getWorkspaces(): Promise<WorkspacesMeResponse> {
  return requestMyWorkspaces();
}

/**
 * Every team the caller can see, as id + name. For a platform admin that is
 * all of them — the header subtracts their own teams to get the admin's other teams.
 */
export async function getVisibleTeams(): Promise<
  Array<{ id: string; name: string }>
> {
  const groups = await getGroups();
  return groups.map((group) => ({ id: group.id, name: group.name }));
}
