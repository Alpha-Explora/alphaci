import {
  APP_ROLE_BADGE_LABELS,
  type AppRole,
  type WorkspaceRole,
  type WorkspaceSummary,
  type WorkspacesMeResponse,
} from '@/shared/api/contracts';

export type {
  WorkspaceRole,
  WorkspaceSummary,
  WorkspacesMeResponse,
} from '@/shared/api/contracts';

export type WorkspaceList =
  WorkspacesMeResponse | { enabled: false; items: WorkspaceSummary[] };

export const WORKSPACES_OFF: WorkspaceList = {
  enabled: false,
  items: [],
};

export type WorkspaceAppRole = AppRole;

export { APP_ROLE_BADGE_LABELS };

export function canCreateWorkspace(
  appRole: WorkspaceAppRole | null | undefined,
) {
  return appRole === 'admin' || appRole === 'lead';
}

export type WorkspaceSwitcherKind =
  'error' | 'disabled' | 'loading' | 'no-team' | 'create' | 'picker';

export function workspaceSwitcherKind(
  status: 'idle' | 'loading' | 'ready' | 'error',
  workspaces: WorkspaceList | null,
  itemCount: number,
  canCreate: boolean,
): WorkspaceSwitcherKind {
  if (status === 'error') return 'error';
  if (workspaces?.enabled === false) return 'disabled';
  if (status === 'loading' || workspaces === null) return 'loading';
  if (itemCount === 0 && !canCreate) return 'no-team';
  if (itemCount === 0) return 'create';
  return 'picker';
}

export function navAvatarInitial(
  session: {
    user: { name?: string; login?: string };
  } | null,
): string {
  return (session?.user.name ?? session?.user.login ?? 'U')
    .slice(0, 1)
    .toUpperCase();
}

export function isPlatformAdminUser(
  guest: boolean,
  session: { appRole?: string; platformRole?: string | null } | null,
): boolean {
  if (guest) return false;
  return (
    session?.appRole === 'admin' || session?.platformRole === 'super_admin'
  );
}

export function adminOtherTeams(
  memberTeams: readonly Pick<WorkspaceSummary, 'id'>[],
  allTeams: readonly { id: string; name: string }[],
): WorkspaceSummary[] {
  const memberIds = new Set(memberTeams.map((team) => team.id));
  return allTeams
    .filter((team) => !memberIds.has(team.id))
    .map((team) => ({
      id: team.id,
      name: team.name,
      kind: 'team' as const,
      role: 'admin' as const,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function selectableWorkspaces(
  workspaces: WorkspaceList | null,
  otherTeams: readonly WorkspaceSummary[],
): WorkspaceSummary[] {
  return [...(workspaces?.items ?? []), ...otherTeams];
}

export type SidebarMainItem =
  'home' | 'projects' | 'teams' | 'checklists' | 'activity' | 'inbox' | 'hosts';

const PLATFORM_ADMIN_ROLES: ReadonlySet<string> = new Set([
  'admin',
  'super_admin',
]);

export function canOpenTeamActivity(input: {
  guest: boolean;
  appRole?: WorkspaceAppRole | null;
  platformRole?: string | null;
  teamRole?: WorkspaceRole | null;
}): boolean {
  if (input.guest) return false;
  if (input.appRole === 'admin') return true;
  if (input.platformRole && PLATFORM_ADMIN_ROLES.has(input.platformRole))
    return true;
  return input.appRole === 'lead' && Boolean(input.teamRole);
}

export const SIDEBAR_SHOWS_CHECKLISTS = false;

export const SIDEBAR_SHOWS_ACTIVITY = false;

export function sidebarMainItems(input: {
  guest: boolean;
  qaChecklistsEnabled: boolean;
  canOpenActivity: boolean;
  showChecklists?: boolean;
  showActivity?: boolean;
  hostsEnabled?: boolean;
}): SidebarMainItem[] {
  const items: SidebarMainItem[] = ['home', 'projects'];
  if (input.guest) return items;
  items.push('teams');
  if (input.hostsEnabled) items.push('hosts');
  const showChecklists = input.showChecklists ?? SIDEBAR_SHOWS_CHECKLISTS;
  if (showChecklists && input.qaChecklistsEnabled) items.push('checklists');
  const showActivity = input.showActivity ?? SIDEBAR_SHOWS_ACTIVITY;
  if (showActivity && input.canOpenActivity) items.push('activity');
  items.push('inbox');
  return items;
}

export function sessionAppRole(
  session: { appRole?: WorkspaceAppRole } | null,
): WorkspaceAppRole {
  return session?.appRole ?? 'member';
}

export function reducedMotionEnabled(value: boolean | null): boolean {
  return value ?? false;
}
