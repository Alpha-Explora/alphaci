import type { WorkspaceSummary } from './workspace-types';

export function pageWorkspaceToSelect(input: {
  pageWorkspaceId: string | null | undefined;
  appliedFor: string | null;
  members: { items: readonly Pick<WorkspaceSummary, 'id'>[] } | null;
  others: readonly Pick<WorkspaceSummary, 'id'>[];
}): string | null {
  const { pageWorkspaceId, appliedFor, members, others } = input;
  if (!pageWorkspaceId || !members || pageWorkspaceId === appliedFor)
    return null;
  const listed = [...members.items, ...others].some(
    (team) => team.id === pageWorkspaceId,
  );
  return listed ? pageWorkspaceId : null;
}
