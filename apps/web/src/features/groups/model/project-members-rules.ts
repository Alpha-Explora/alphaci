import type { AppRole } from '@/shared/api/contracts';
import { ApiError } from '@/shared/api/request';

import type {
  DeliveryProjectMember,
  DeliveryProjectMemberKind,
  GroupMember,
  ProjectMemberGithubAccess,
} from '../data/hierarchy-contracts';

type Role = AppRole | null | undefined;

const MEMBER_MANAGERS: ReadonlyArray<AppRole> = ['lead', 'admin'];

export function canManageProjectMembers(appRole: Role): boolean {
  return (
    appRole !== null &&
    appRole !== undefined &&
    MEMBER_MANAGERS.includes(appRole)
  );
}

export const PROJECT_MEMBERS_ANCHOR = 'members';

export function projectMembersHref(
  groupId: string,
  deliveryProjectId: string,
): string {
  return `/groups/${encodeURIComponent(groupId)}/delivery-projects/${encodeURIComponent(deliveryProjectId)}#${PROJECT_MEMBERS_ANCHOR}`;
}

export function opensOnProjectMembers(hash: string): boolean {
  return hash === `#${PROJECT_MEMBERS_ANCHOR}`;
}

export const MEMBER_KIND_LABELS: Readonly<
  Record<DeliveryProjectMemberKind, string>
> = {
  developer: 'Developer',
  qa: 'QA Team',
};

export function candidateKind(
  member: Pick<GroupMember, 'appRole'>,
): DeliveryProjectMemberKind | null {
  if (member.appRole === 'member') return 'developer';
  if (member.appRole === 'qa') return 'qa';
  return null;
}

function isEligibleRole(member: GroupMember): boolean {
  if (member.appRole) return candidateKind(member) !== null;
  return member.role !== 'admin' && member.role !== 'delegated_lead';
}

export function eligibleProjectMemberCandidates(
  teamMembers: ReadonlyArray<GroupMember>,
  projectMembers: ReadonlyArray<DeliveryProjectMember>,
): GroupMember[] {
  const inProject = new Set(
    projectMembers
      .filter((member) => member.status === 'active')
      .map((member) => member.userId),
  );
  return teamMembers.filter(
    (member) =>
      member.memberStatus === 'active' &&
      isEligibleRole(member) &&
      !inProject.has(member.userId),
  );
}

export function memberDisplayName(
  member: Pick<DeliveryProjectMember, 'name' | 'login'>,
): string {
  return member.name || member.login || 'Member';
}

export const QA_ACCESS_NOTE =
  'QA Team get no GitHub write access. They run Playwright in QA Studio through AlphaCI.';

export const STUB_SYNC_NOTE =
  'GitHub access is granted once live GitHub sync is switched on.';

export const RESYNC_NOTE =
  "Re-sync re-applies Developers' Write on the repositories created in this Project. Attached repositories are skipped.";

function repositories(count: number): string {
  return count === 1 ? '1 repository' : `${count} repositories`;
}

export function addedMessage(
  member: DeliveryProjectMember,
  access: ProjectMemberGithubAccess,
): string {
  const name = memberDisplayName(member);
  if (member.memberKind === 'qa')
    return `${name} joined as QA Team. ${QA_ACCESS_NOTE}`;
  if (access.syncMode !== 'live')
    return `${name} joined as a Developer. ${STUB_SYNC_NOTE}`;
  if (access.repositoriesQueued > 0) {
    return `${name} joined as a Developer. Granting Write on ${repositories(access.repositoriesQueued)}…`;
  }
  return `${name} joined as a Developer. Write is granted on each repository created in this Project.`;
}

export function removedMessage(
  member: DeliveryProjectMember,
  access: ProjectMemberGithubAccess,
): string {
  const name = memberDisplayName(member);
  if (
    member.memberKind === 'developer' &&
    access.syncMode === 'live' &&
    access.repositoriesQueued > 0
  ) {
    return `${name} was removed. Removing Write from ${repositories(access.repositoriesQueued)}…`;
  }
  return `${name} was removed from this Project.`;
}

export function resyncedMessage(repositoriesQueued: number): string {
  return repositoriesQueued > 0
    ? `Granting Write on ${repositories(repositoriesQueued)}…`
    : "Every Developer already has Write on this Project's repositories.";
}

export const DEV_LEAD_NOTE =
  'Pull requests into dev and uat need their approval.';

export function devLeadMessage(
  member: DeliveryProjectMember,
  isDevLead: boolean,
): string {
  const name = memberDisplayName(member);
  return isDevLead
    ? `${name} is now the dev lead. ${DEV_LEAD_NOTE}`
    : `${name} is no longer the dev lead. Pull requests no longer need approval.`;
}

export type MemberAction = 'load' | 'add' | 'remove' | 'sync' | 'dev-lead';

const CODE_MESSAGES: Readonly<Record<string, string>> = {
  PROJECT_MEMBER_ROLE_NOT_ALLOWED:
    "Leads and admins already manage every repository in the team, so they aren't added to a Project.",
  PROJECT_MEMBER_NOT_IN_TEAM:
    "That person isn't an active member of this Project's team. Add them to the team first.",
  PROJECT_ARCHIVED:
    'This Project is archived. Reopen it before changing its members.',
  DEV_LEAD_NOT_A_PROJECT_DEVELOPER:
    'Only a Developer in this Project can be its dev lead.',
  PROJECT_MEMBER_NOT_FOUND:
    'That person is no longer a member of this Project.',
};

const FALLBACKS: Readonly<Record<MemberAction, string>> = {
  load: 'Project members could not be loaded.',
  add: 'The member could not be added. Please try again.',
  remove: 'The member could not be removed. Please try again.',
  sync: 'GitHub access could not be re-synced. Please try again.',
  'dev-lead': 'The dev lead could not be changed. Please try again.',
};

export function apiErrorCode(cause: unknown): string {
  if (!(cause instanceof ApiError)) return '';
  const body = cause.details;
  if (typeof body !== 'object' || body === null || !('code' in body)) return '';
  const { code } = body as { code: unknown };
  return typeof code === 'string' ? code.toUpperCase() : '';
}

function statusMessage(cause: unknown): string | null {
  if (!(cause instanceof ApiError)) return null;
  if (cause.status === 403)
    return "Only the team's leads and admins can change Project members.";
  if (cause.status === 404)
    return "This Project no longer exists, or it isn't in your team.";
  if (cause.status === 503)
    return `GitHub access can't be re-synced yet. ${STUB_SYNC_NOTE}`;
  return null;
}

export function projectMemberErrorMessage(
  cause: unknown,
  action: MemberAction,
): string {
  return (
    CODE_MESSAGES[apiErrorCode(cause)] ??
    statusMessage(cause) ??
    FALLBACKS[action]
  );
}
