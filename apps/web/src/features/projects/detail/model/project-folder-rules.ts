import type {
  FolderRepoRole,
  ProjectFolderRepository,
  ProjectFolderSummary,
  RepoSwitchOption,
  RepoSwitchOptionDisplay,
  RepoSwitchPresentation,
} from './project-folder-types';
import { tabFromHash, type ProjectDetailTab } from './project-detail-tab-rules';

const ROLE_ORDER: ReadonlyArray<FolderRepoRole> = [
  'frontend',
  'backend',
  'service',
  'app',
];

const ROLE_LABELS: Record<FolderRepoRole, string> = {
  frontend: 'FRONTEND',
  backend: 'BACKEND',
  service: 'SERVICE',
  app: 'APP',
};

const UNKNOWN_ROLE_LABEL = 'REPO';

export const UNLINKED_REPO_HINT = 'Not linked to an AlphaCI project yet';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stringOrNull(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function readRole(value: unknown): FolderRepoRole | null {
  return ROLE_ORDER.includes(value as FolderRepoRole)
    ? (value as FolderRepoRole)
    : null;
}

function readRepository(value: unknown): ProjectFolderRepository | null {
  if (!isRecord(value)) return null;
  const repoFullName = stringOrNull(value.repoFullName);
  const name = stringOrNull(value.name) ?? repoFullName;
  if (!name) return null;
  return {
    projectId: stringOrNull(value.projectId),
    name,
    repoFullName,
    role: readRole(value.role),
    status: stringOrNull(value.status),
  };
}

function roleRank(role: FolderRepoRole | null): number {
  return role ? ROLE_ORDER.indexOf(role) : ROLE_ORDER.length;
}

export function normaliseProjectFolder(
  raw: unknown,
): ProjectFolderSummary | null {
  if (!isRecord(raw) || !Array.isArray(raw.repositories)) return null;
  const repositories = raw.repositories
    .map(readRepository)
    .filter((repo): repo is ProjectFolderRepository => repo !== null)
    .map((repo, index) => ({ repo, index }))
    .sort(
      (a, b) =>
        roleRank(a.repo.role) - roleRank(b.repo.role) || a.index - b.index,
    )
    .map(({ repo }) => repo);
  return {
    deliveryProjectId: stringOrNull(raw.deliveryProjectId),
    groupId: stringOrNull(raw.groupId),
    name: typeof raw.name === 'string' ? raw.name.trim() : '',
    ...(typeof raw.canAccessQa === 'boolean' && {
      canAccessQa: raw.canAccessQa,
    }),
    repositories,
  };
}

export function roleLabel(role: FolderRepoRole | null | undefined): string {
  return role ? ROLE_LABELS[role] : UNKNOWN_ROLE_LABEL;
}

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
  return folder.repositories.map((repo, index, all) => {
    const pair = repoPairName(repo, all);
    const previous = index > 0 ? all[index - 1] : undefined;
    return {
      key: repo.projectId ?? `repo:${repo.repoFullName ?? repo.name}`,
      projectId: repo.projectId,
      role: repo.role,
      roleLabel: roleLabel(repo.role),
      label: repoShortName(repo),
      pairName: pair,
      startsPair:
        pair !== null && (!previous || repoPairName(previous, all) !== pair),
      repoFullName: repo.repoFullName,
      current: repo.projectId !== null && repo.projectId === currentProjectId,
      disabled: repo.projectId === null,
    };
  });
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

export function repoPairName(
  repo: ProjectFolderRepository,
  repositories: ReadonlyArray<ProjectFolderRepository>,
): string | null {
  const stem = pairStem(repo);
  if (!stem || !completePairs(repositories).has(stem)) return null;
  return repoShortName(repo).replace(PAIR_SUFFIX, '');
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

export function repoSwitchOptionDisplay(
  option: RepoSwitchOption,
  pendingId: string | null,
): RepoSwitchOptionDisplay {
  return { ...pairDisplay(option), ...availabilityDisplay(option, pendingId) };
}

function pairDisplay(
  option: RepoSwitchOption,
): Pick<
  RepoSwitchOptionDisplay,
  'pairHeading' | 'ariaLabel' | 'paired' | 'showName'
> {
  const { pairName } = option;
  if (!pairName) {
    return {
      pairHeading: null,
      ariaLabel: undefined,
      paired: undefined,
      showName: true,
    };
  }
  return {
    pairHeading: option.startsPair ? pairName : null,
    ariaLabel: `${pairName} ${option.roleLabel.toLowerCase()}`,
    paired: true,
    showName: false,
  };
}

function availabilityDisplay(
  option: RepoSwitchOption,
  pendingId: string | null,
): Pick<RepoSwitchOptionDisplay, 'pending' | 'tooltip' | 'title'> {
  const pending =
    !option.current && pendingId !== null && option.projectId === pendingId;
  return {
    pending: pending || undefined,
    tooltip: option.disabled ? UNLINKED_REPO_HINT : undefined,
    title: option.disabled ? undefined : option.label,
  };
}

export function nextEnabledIndex(
  options: ReadonlyArray<Pick<RepoSwitchOption, 'disabled'>>,
  from: number,
  step: 1 | -1,
): number {
  const count = options.length;
  for (let offset = 1; offset <= count; offset += 1) {
    const index = (((from + step * offset) % count) + count) % count;
    if (!options[index].disabled) return index;
  }
  return from;
}
