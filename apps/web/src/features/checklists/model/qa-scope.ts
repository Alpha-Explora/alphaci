export type RepositoryRole = 'frontend' | 'backend' | 'service' | 'app';

export type RepositoryRoles = Readonly<
  Record<string, RepositoryRole | null | undefined>
>;

export type QaScope =
  | { kind: 'pending' }
  | {
      kind: 'project';
      deliveryProjectId: string;
      projectName: string;
      projectHref: string | null;
      repositoryRoles?: RepositoryRoles;
    }
  | { kind: 'repository' };

export const REPOSITORY_SCOPE: QaScope = { kind: 'repository' };

export function qaScopeFromFolder(
  status: 'idle' | 'loading' | 'ready' | 'unavailable',
  folder: {
    deliveryProjectId: string | null;
    name: string | null;
    href: string | null;
    repositories?: ReadonlyArray<{
      projectId: string | null;
      role: RepositoryRole | null;
    }>;
  } | null,
): QaScope {
  if (status === 'loading') return { kind: 'pending' };
  if (status !== 'ready' || !folder?.deliveryProjectId) return REPOSITORY_SCOPE;
  return {
    kind: 'project',
    deliveryProjectId: folder.deliveryProjectId,
    projectName: folder.name?.trim() || 'this Project',
    projectHref: folder.href,
    repositoryRoles: rolesOf(folder.repositories ?? []),
  };
}

function rolesOf(
  repositories: ReadonlyArray<{
    projectId: string | null;
    role: RepositoryRole | null;
  }>,
): RepositoryRoles {
  const roles: Record<string, RepositoryRole | null> = {};
  for (const repository of repositories) {
    if (repository.projectId) roles[repository.projectId] = repository.role;
  }
  return roles;
}

export function withProjectOnPage(scope: QaScope): QaScope {
  return scope.kind === 'project' ? { ...scope, projectHref: null } : scope;
}
