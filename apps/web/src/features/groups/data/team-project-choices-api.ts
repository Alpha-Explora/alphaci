import type { TeamProjectChoice } from '@/features/groups/data/hierarchy-contracts';
import type { TeamProjectFoldersResponse } from '@/shared/api/contracts';
import { request } from '@/shared/api/request';

export function toTeamProjectChoices(
  reply: Pick<TeamProjectFoldersResponse, 'folders'>,
): TeamProjectChoice[] {
  return reply.folders
    .map(({ deliveryProjectId, name }) => ({ deliveryProjectId, name }))
    .sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
    );
}

export async function getTeamProjectChoices(
  groupId: string,
): Promise<TeamProjectChoice[]> {
  const reply = await request<TeamProjectFoldersResponse>(
    `/groups/${encodeURIComponent(groupId)}/project-folders`,
  );
  return toTeamProjectChoices(reply);
}
