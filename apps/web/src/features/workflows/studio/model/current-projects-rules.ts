const SAFE_ID = /^[A-Za-z0-9_-]{1,100}$/;

function safeId(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? '';
  return SAFE_ID.test(trimmed) ? trimmed : null;
}

export function headerTeam<T extends { id: string }>(
  teams: readonly T[],
  headerWorkspaceId: string | null | undefined,
): T | null {
  if (headerWorkspaceId)
    return teams.find((team) => team.id === headerWorkspaceId) ?? null;
  return teams[0] ?? null;
}

export interface ProjectsDeepLink {
  groupId: string | null;
  projectId: string | null;
  opensSetup: boolean;
  opensNewProject: boolean;
}

export function readProjectsDeepLink(params: {
  get: (key: string) => string | null;
}): ProjectsDeepLink {
  return {
    groupId: safeId(params.get('group')),
    projectId: safeId(params.get('project')),
    opensSetup: params.get('tab') === 'setup',
    opensNewProject: params.get('new') === 'project',
  };
}

export function teamProjectsHref(groupId: string): string {
  return `/workflows?${new URLSearchParams({ group: groupId }).toString()}`;
}

export function newProjectHref(groupId?: string | null): string {
  const params = new URLSearchParams();
  if (groupId) params.set('group', groupId);
  params.set('new', 'project');
  return `/workflows?${params.toString()}`;
}

export function nextNewProjectTeam(
  current: string | null | undefined,
  teamId: string | null,
): string | null | undefined {
  if (current === null || !teamId) return current;
  if (current === undefined) return teamId;
  return current === teamId ? current : null;
}

export function linkedProjectFolderId(
  link: ProjectsDeepLink,
  teamId: string,
): string | null {
  if (link.opensSetup || !link.projectId) return null;
  if (link.groupId && link.groupId !== teamId) return null;
  return link.projectId;
}

export function nextMenuIndex(
  key: string,
  current: number,
  count: number,
): number | null {
  if (count <= 0) return null;
  if (key === 'ArrowDown') return current < 0 ? 0 : (current + 1) % count;
  if (key === 'ArrowUp')
    return current < 0 ? count - 1 : (current - 1 + count) % count;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return null;
}
