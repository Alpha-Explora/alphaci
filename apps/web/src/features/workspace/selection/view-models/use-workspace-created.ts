'use client';

import { useRouter } from 'next/navigation';

import { useWorkspaceSelection } from '../views/workspace-selection-context';

export function useWorkspaceCreated(
  onWorkspaceCreated?: (workspaceId: string) => void,
): (group: { id: string }) => void {
  const router = useRouter();
  const { setSelectedWorkspaceId } = useWorkspaceSelection();
  return (group) => {
    setSelectedWorkspaceId(group.id);
    onWorkspaceCreated?.(group.id);
    router.push(
      `/workflows?${new URLSearchParams({ group: group.id, created: 'workspace' })}`,
    );
  };
}
