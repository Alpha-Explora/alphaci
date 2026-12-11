import { NO_PROJECT_YET_MESSAGE } from '@/features/groups';
import { folderLandingProjectId } from '@/features/teams/project-folders';
import { APP_ROLE_BADGE_LABELS } from '@/shared/api/contracts';

import type {
  HomePersona,
  HomeRoleBadge,
  HomeScope,
  HomeSectionStates,
} from './home-persona-types';
import { isEmptyWorkspace } from './home-rules';
import type {
  AppRole,
  ProjectFolder,
  TeamQaOverview,
  TeamQaProject,
} from './home-types';

const ROLE_PERSONAS: ReadonlyMap<string, HomePersona> = new Map<
  string,
  HomePersona
>([
  ['member', 'developer'],
  ['qa', 'qa'],
  ['lead', 'product-owner'],
  ['admin', 'product-owner'],
]);

export function homePersonaFor(input: {
  appRole: AppRole | null | undefined;
  qaChecklistsEnabled: boolean;
}): HomePersona {
  const persona = ROLE_PERSONAS.get(input.appRole ?? '') ?? 'team';
  if (persona === 'qa' && !input.qaChecklistsEnabled) return 'team';
  return persona;
}

const BADGE_ROLES: ReadonlySet<string> = new Set(
  Object.keys(APP_ROLE_BADGE_LABELS),
);

export function homeRoleBadge(
  appRole: AppRole | null | undefined,
): HomeRoleBadge | null {
  if (!appRole || !BADGE_ROLES.has(appRole)) return null;
  return { role: appRole, label: APP_ROLE_BADGE_LABELS[appRole] };
}

const PERSONA_MEMBERSHIP: Readonly<
  Record<HomePersona, 'developer' | 'qa' | null>
> = {
  team: null,
  developer: 'developer',
  qa: 'qa',
  'product-owner': null,
};

const FALLBACK_LINES: Readonly<Record<HomePersona, string | null>> = {
  team: null,
  developer: "Your Product owner hasn't added you to a Project yet.",
  qa: "You haven't been added to a Project as QA yet.",
  'product-owner': null,
};

export function teamProjectIds(
  folders: ReadonlyArray<ProjectFolder>,
  overview: TeamQaOverview | null,
): string[] {
  const ids = folders.map((folder) => folder.deliveryProjectId);
  const extra = (overview?.projects ?? []).map(
    (project) => project.deliveryProject.id,
  );
  return [...new Set([...ids, ...extra])];
}

export function homeScopeFor(input: {
  persona: HomePersona;
  folders: ReadonlyArray<ProjectFolder>;
  overview: TeamQaOverview | null;
}): HomeScope {
  const team = teamProjectIds(input.folders, input.overview);
  const membership = PERSONA_MEMBERSHIP[input.persona];
  if (!membership || !input.overview) return { mode: 'team', projectIds: team };
  const mine = input.overview.projects
    .filter((project) => project.viewerMembership === membership)
    .map((project) => project.deliveryProject.id);
  if (mine.length > 0) return { mode: 'mine', projectIds: mine };
  return { mode: 'fallback', projectIds: team };
}

export function scopeFallbackLine(
  persona: HomePersona,
  scope: HomeScope,
): string | null {
  return scope.mode === 'fallback' ? FALLBACK_LINES[persona] : null;
}

export function foldersInScope(
  folders: ReadonlyArray<ProjectFolder>,
  scope: HomeScope,
): ProjectFolder[] {
  const ids = new Set(scope.projectIds);
  return folders.filter((folder) => ids.has(folder.deliveryProjectId));
}

export function qaProjectsInScope(
  overview: TeamQaOverview | null,
  scope: HomeScope,
): TeamQaProject[] {
  const ids = new Set(scope.projectIds);
  return (overview?.projects ?? []).filter((project) =>
    ids.has(project.deliveryProject.id),
  );
}

const enc = encodeURIComponent;

export function deliveryProjectHref(
  groupId: string,
  deliveryProjectId: string,
): string {
  return `/groups/${enc(groupId)}/delivery-projects/${enc(deliveryProjectId)}`;
}

export function projectPageHref(projectId: string): string {
  return `/projects/${enc(projectId)}`;
}

export interface HomeLinkContext {
  groupId: string;
  folders: ReadonlyMap<string, ProjectFolder>;
}

export function homeLinkContext(
  groupId: string,
  folders: ReadonlyArray<ProjectFolder>,
): HomeLinkContext {
  return {
    groupId,
    folders: new Map(
      folders.map((folder) => [folder.deliveryProjectId, folder]),
    ),
  };
}

export function projectStudioHref(
  links: HomeLinkContext,
  deliveryProjectId: string,
  tab: 'qa' | 'po',
): string {
  const folder = links.folders.get(deliveryProjectId);
  const landing = folder ? folderLandingProjectId(folder) : null;
  if (landing) return `${projectPageHref(landing)}#${tab}`;
  return deliveryProjectHref(links.groupId, deliveryProjectId);
}

export const WAITING_FOR_FIRST_PROJECT =
  'Waiting for your Product owner to create the first Project.';

export const MY_WORK_EMPTY_LINE = NO_PROJECT_YET_MESSAGE;

export function homeEmptyStateFor(persona: HomePersona): 'journey' | 'waiting' {
  return persona === 'developer' || persona === 'qa' ? 'waiting' : 'journey';
}

export function isPersonaHomeEmpty(input: {
  states: Pick<HomeSectionStates, 'projects' | 'folders'>;
  projectCount: number;
  teamProjectCount: number;
}): boolean {
  const { projects, folders } = input.states;
  if (folders.status === 'error') return false;
  return isEmptyWorkspace({
    loading: projects.status === 'loading' || folders.status === 'loading',
    projectCount: input.projectCount,
    deliveryProjectCount: input.teamProjectCount,
  });
}
