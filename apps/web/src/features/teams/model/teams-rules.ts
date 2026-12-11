import { ApiError } from '@/shared/api/request';

import type { Team } from './teams-types';

export function resolveSelectedTeam(
  teams: readonly Team[] | null,
  selectedId: string | null,
): Team | null {
  const list = teams ?? [];
  return list.find((team) => team.id === selectedId) ?? list[0] ?? null;
}

export function memberCountLabel(count: number): string {
  return `${count} ${count === 1 ? 'member' : 'members'}`;
}

const GENERIC_LOAD_ERROR = 'Could not load this team.';

export function toUserError(err: unknown): string {
  if (!(err instanceof ApiError)) return GENERIC_LOAD_ERROR;

  switch (err.status) {
    case 401:
      return 'Your session expired. Please sign in again.';
    case 403:
      return 'You do not have access to this team.';
    case 404:
      return 'This team no longer exists.';
    default:
      return GENERIC_LOAD_ERROR;
  }
}

export interface TeamsDeepLink {
  workspaceId: string | null;
  section: string | null;
  checklistId: string | null;
  projectId: string | null;
}

export const EMPTY_TEAMS_DEEP_LINK: TeamsDeepLink = {
  workspaceId: null,
  section: null,
  checklistId: null,
  projectId: null,
};

export const TEAMS_PROJECTS_SECTION = 'projects';

export function parseTeamsDeepLink(search: string): TeamsDeepLink {
  const params = new URLSearchParams(search);
  return {
    workspaceId: params.get('workspace') || null,
    section: params.get('section') || null,
    checklistId: params.get('checklist') || null,
    projectId: params.get('project') || null,
  };
}

export function linksToProjects(
  deepLink: TeamsDeepLink | null | undefined,
): boolean {
  return (
    deepLink?.section === TEAMS_PROJECTS_SECTION || Boolean(deepLink?.projectId)
  );
}

export function linkedItemId(
  itemId: string | null | undefined,
  linkedTeamId: string | null | undefined,
  teamId: string,
): string | null {
  if (!itemId) return null;
  if (linkedTeamId && linkedTeamId !== teamId) return null;
  return itemId;
}

export const TEAM_PAGE_PATHS = {
  members: '/teams',
  checklists: '/checklists',
  activity: '/activity',
  settings: '/settings',
  projects: '/workflows',
} as const;

export const SETTINGS_TEAM_TAB = 'team';

function withQuery(
  path: string,
  entries: Array<[string, string | null]>,
): string {
  const params = new URLSearchParams();
  for (const [key, value] of entries) {
    if (value) params.set(key, value);
  }
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

export function legacyTeamsRedirect(deepLink: TeamsDeepLink): string | null {
  const { workspaceId, section, checklistId, projectId } = deepLink;
  if (section === 'qa-checklists') {
    return withQuery(TEAM_PAGE_PATHS.checklists, [
      ['workspace', workspaceId],
      ['checklist', checklistId],
    ]);
  }
  if (section === 'activity') {
    return withQuery(TEAM_PAGE_PATHS.activity, [['workspace', workspaceId]]);
  }
  if (section === 'settings') {
    return withQuery(TEAM_PAGE_PATHS.settings, [
      ['tab', SETTINGS_TEAM_TAB],
      ['workspace', workspaceId],
    ]);
  }
  if (linksToProjects(deepLink)) {
    return withQuery(TEAM_PAGE_PATHS.projects, [
      ['group', workspaceId],
      ['project', projectId],
    ]);
  }
  return null;
}

const TEAM_SETTINGS_ROLES: ReadonlySet<string> = new Set([
  'admin',
  'delegated_lead',
]);

export function canManageTeamSettings(
  teamRole: string | null | undefined,
): boolean {
  return Boolean(teamRole) && TEAM_SETTINGS_ROLES.has(teamRole as string);
}

export function teamMembersHref(workspaceId?: string | null): string {
  return withQuery(TEAM_PAGE_PATHS.members, [
    ['workspace', workspaceId ?? null],
  ]);
}
