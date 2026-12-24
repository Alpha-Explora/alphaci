import type {
  FolderRepoRole,
  ProjectFolderRepository,
  ProjectFolderSummary,
  RepoSwitchOption,
  RepoSwitchPresentation,
} from './project-folder-types';
import { tabFromHash, type ProjectDetailTab } from './project-detail-tab-rules';

const ROLE_LABELS: Record<FolderRepoRole, string> = {
  frontend: 'Frontend',
  backend: 'Backend',
  service: 'Service',
  app: 'App',
};

export const UNLINKED_REPO_HINT = 'Not linked to an AlphaCI project yet';

export const REPO_SEARCH_FROM = 8;

export function repoShortName(
  repo: Pick<ProjectFolderRepository, 'name' | 'repoFullName'>,
): string {
  if (!repo.repoFullName) return repo.name;
  return repo.repoFullName.split('/').at(-1) || repo.repoFullName;
}

export function defaultRepoForFolder(
  folder: Pick<ProjectFolderSummary, 'repositories'> | null | undefined,
): ProjectFolderRepository | null {
  const linked = (folder?.repositories ?? []).filter(
    (repo) => repo.projectId !== null,
  );
  return linked.find((repo) => repo.role === 'frontend') ?? linked[0] ?? null;
}

export function hasRepoSwitch(
  folder: ProjectFolderSummary | null | undefined,
): folder is ProjectFolderSummary {
  return (folder?.repositories.length ?? 0) >= 2;
}

export function repoSwitchOptions(
  folder: ProjectFolderSummary,
  currentProjectId: string,
): RepoSwitchOption[] {
  const { repositories } = folder;
  const rolesDiffer = new Set(repositories.map(({ role }) => role)).size > 1;
  return repositories.map((repo) => ({
    key: repo.projectId ?? `repo:${repo.repoFullName ?? repo.name}`,
    projectId: repo.projectId,
    roleLabel: rolesDiffer && repo.role ? ROLE_LABELS[repo.role] : null,
    label: repoShortName(repo),
    current: repo.projectId !== null && repo.projectId === currentProjectId,
  }));
}

export function matchingRepositories(
  options: ReadonlyArray<RepoSwitchOption>,
  search: string,
): RepoSwitchOption[] {
  const text = search.trim().toLowerCase();
  return options.filter(({ label }) => label.toLowerCase().includes(text));
}

export function switchHref(
  targetProjectId: string,
  currentHash: string | null | undefined,
  visibleTabs: ReadonlyArray<ProjectDetailTab>,
): string {
  const asked = tabFromHash(currentHash);
  const tab: ProjectDetailTab =
    asked && visibleTabs.includes(asked) ? asked : 'overview';
  return `/projects/${encodeURIComponent(targetProjectId)}#${tab}`;
}

export function manageProjectHref(
  folder:
    | Pick<ProjectFolderSummary, 'groupId' | 'deliveryProjectId'>
    | null
    | undefined,
): string | null {
  if (!folder?.groupId || !folder.deliveryProjectId) return null;
  const params = new URLSearchParams({
    group: folder.groupId,
    project: folder.deliveryProjectId,
  });
  return `/workflows?${params.toString()}`;
}

export const SINGLE_REPO_PRESENTATION: RepoSwitchPresentation = {
  projectName: null,
  options: [],
};

const PAIR_SUFFIX = /-(fe|be)$/i;

function pairStem(repo: ProjectFolderRepository): string | null {
  const name = repoShortName(repo);
  return PAIR_SUFFIX.test(name)
    ? name.replace(PAIR_SUFFIX, '').toLowerCase()
    : null;
}

export function switchRepositories(
  folder: ProjectFolderSummary,
): ProjectFolderRepository[] {
  const pairs = completePairs(folder.repositories);
  const placed = new Set<ProjectFolderRepository>();
  const ordered: ProjectFolderRepository[] = [];
  for (const repo of folder.repositories) {
    if (placed.has(repo)) continue;
    const stem = pairStem(repo);
    const pair = stem ? pairs.get(stem) : undefined;
    for (const member of pair ?? [repo]) {
      placed.add(member);
      ordered.push(member);
    }
  }
  return ordered;
}

function completePairs(
  repositories: ReadonlyArray<ProjectFolderRepository>,
): Map<string, [ProjectFolderRepository, ProjectFolderRepository]> {
  const byStem = new Map<string, ProjectFolderRepository[]>();
  for (const repo of repositories) {
    const stem = pairStem(repo);
    if (stem) byStem.set(stem, [...(byStem.get(stem) ?? []), repo]);
  }
  const pairs = new Map<
    string,
    [ProjectFolderRepository, ProjectFolderRepository]
  >();
  for (const [stem, members] of byStem) {
    const frontend = members.find((repo) => repo.role === 'frontend');
    const backend = members.find((repo) => repo.role === 'backend');
    if (members.length === 2 && frontend && backend)
      pairs.set(stem, [frontend, backend]);
  }
  return pairs;
}

export function repoSwitchPresentation(
  folder: ProjectFolderSummary | null | undefined,
  currentProjectId: string,
): RepoSwitchPresentation {
  if (!hasRepoSwitch(folder) || !folder.name) return SINGLE_REPO_PRESENTATION;
  const repositories = switchRepositories(folder);
  return {
    projectName: folder.name,
    options:
      repositories.length >= 2
        ? repoSwitchOptions({ ...folder, repositories }, currentProjectId)
        : [],
  };
}
