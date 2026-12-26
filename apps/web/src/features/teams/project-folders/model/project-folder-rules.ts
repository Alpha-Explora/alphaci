import type {
  DeletedRepository,
  DeleteProjectFailure,
  DeleteProjectOutcome,
  MoveAccessLoss,
  ProjectFolder,
  RepoRole,
} from './project-folder-types';

import {
  NO_PROJECT_YET_MESSAGE,
  PROJECT_CREATE_FORBIDDEN_MESSAGE,
  PROJECT_FEATURES_REQUIRED_MESSAGE,
  creationRefusalMessage,
  repositoryBlockedByFeatures,
} from '@/features/groups';
import { seesProjectAsProduct, studioTabFor } from '@/features/projects/detail';
import type { AppRole } from '@/shared/api/contracts';

type Json = Record<string, unknown>;

function asRecord(value: unknown): Json | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Json)
    : null;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function readOptionalString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

function isPresent<T>(value: T | null): value is T {
  return value !== null;
}

function readDeletedRepository(value: unknown): DeletedRepository | null {
  const raw = asRecord(value);
  const repositoryId = readOptionalString(raw?.repositoryId);
  if (!raw || !repositoryId) return null;
  return {
    repositoryId,
    name: readOptionalString(raw.name) ?? 'Unnamed repository',
    projectId: readOptionalString(raw.projectId),
    githubRepoDeleted: raw.githubRepoDeleted === true,
  };
}

const ROLE_LABELS: Record<RepoRole, string> = {
  frontend: 'Frontend',
  backend: 'Backend',
  service: 'Service',
  app: 'App',
};

export function repoRoleLabel(role: RepoRole): string {
  return ROLE_LABELS[role];
}

function plural(
  count: number,
  singular: string,
  pluralForm = `${singular}s`,
): string {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

export function repositoryCountLabel(count: number): string {
  return plural(count, 'repository', 'repositories');
}

export function repoDisplayName(repo: {
  name: string;
  repoFullName: string | null;
}): string {
  if (!repo.repoFullName) return repo.name;
  return repo.repoFullName.split('/').at(-1) || repo.repoFullName;
}

export function folderProjectIds(folder: ProjectFolder): string[] {
  const ids: string[] = [];
  for (const repo of folder.repositories) {
    if (repo.project && !ids.includes(repo.project.id))
      ids.push(repo.project.id);
  }
  return ids;
}

export function verifyProjectId(folder: ProjectFolder): string | null {
  const linked = folder.repositories
    .map((repo) => repo.project)
    .filter(isPresent);
  const frontend = linked.find((project) => project.role === 'frontend');
  const app = linked.find((project) => project.role === 'app');
  return (frontend ?? app)?.id ?? null;
}

export function folderLandingProjectId(folder: ProjectFolder): string | null {
  const linked = folder.repositories
    .map((repo) => repo.project)
    .filter(isPresent);
  return (
    (linked.find((project) => project.role === 'frontend') ?? linked[0])?.id ??
    null
  );
}

export function moveTargets(
  folders: ReadonlyArray<ProjectFolder>,
  currentFolderId: string,
): ProjectFolder[] {
  return folders.filter(
    (folder) => folder.deliveryProjectId !== currentFolderId,
  );
}

export function findFolder(
  folders: ReadonlyArray<ProjectFolder>,
  deliveryProjectId: string | null,
): ProjectFolder | null {
  if (!deliveryProjectId) return null;
  return (
    folders.find((folder) => folder.deliveryProjectId === deliveryProjectId) ??
    null
  );
}

export const FEATURES_REQUIRED_NOTE = PROJECT_FEATURES_REQUIRED_MESSAGE;
export const FEATURE_NUDGE_MESSAGE =
  'Add a Feature so Developers can add repositories.';

export type AddRepositoryState = 'enabled' | 'blocked' | 'hidden';

export interface FolderFeatureGate {
  addRepository: AddRepositoryState;
  importRepositories: boolean;
  featureNudge: boolean;
}

export function folderFeatureGate(
  folder: Pick<ProjectFolder, 'featureCount'>,
  caller: {
    appRole: AppRole | null | undefined;
    canCreateProject: boolean;
    canCreateRepository: boolean;
    canManageRequirements: boolean;
    qaChecklistsEnabled: boolean;
  },
): FolderFeatureGate {
  const blocked =
    caller.qaChecklistsEnabled &&
    repositoryBlockedByFeatures(caller.appRole, folder.featureCount);
  let addRepository: AddRepositoryState = 'hidden';
  if (caller.canCreateRepository)
    addRepository = blocked ? 'blocked' : 'enabled';
  return {
    addRepository,
    importRepositories:
      !blocked && (caller.canCreateRepository || caller.canCreateProject),
    featureNudge: folder.featureCount === 0 && caller.canManageRequirements,
  };
}

export function folderBoardHref(folder: ProjectFolder): string | null {
  const projectId = folderLandingProjectId(folder);
  return projectId ? `/projects/${encodeURIComponent(projectId)}#board` : null;
}

export function withFeatureCounts(
  folders: ReadonlyArray<ProjectFolder>,
  counts: Readonly<Record<string, number>>,
): ProjectFolder[] {
  return folders.map((folder) => {
    const known = counts[folder.deliveryProjectId];
    return known === undefined || known === folder.featureCount
      ? folder
      : { ...folder, featureCount: known };
  });
}

export function projectDashboardHref(projectId: string): string {
  return `/projects/${encodeURIComponent(projectId)}`;
}

export function repoChipOpens(
  appRole: AppRole | null | undefined,
  role: RepoRole | null,
): boolean {
  return !seesProjectAsProduct(appRole) || role === 'frontend';
}

export function studioLinkFor(
  appRole: AppRole | null | undefined,
  projectId: string,
): { label: string; href: string } | null {
  const tab = studioTabFor(appRole);
  if (!tab) return null;
  return {
    label: tab === 'po' ? 'Open PO Studio' : 'Verify in QA Studio',
    href: `${projectDashboardHref(projectId)}#${tab}`,
  };
}

export function createRepositoryHref(
  groupId: string,
  deliveryProjectId?: string,
): string {
  const params = new URLSearchParams({ tab: 'setup', group: groupId });
  if (deliveryProjectId) params.set('project', deliveryProjectId);
  return `/workflows?${params.toString()}`;
}

export const EMPTY_PROJECTS_CREATOR_LINE =
  'Create the first Project for this team.';
export const EMPTY_PROJECTS_DEVELOPER_LINE = NO_PROJECT_YET_MESSAGE;

export function emptyProjectsCopy(caller: {
  canCreateProject: boolean;
  canCreateRepository: boolean;
}): string | null {
  if (caller.canCreateProject) return EMPTY_PROJECTS_CREATOR_LINE;
  if (caller.canCreateRepository) return EMPTY_PROJECTS_DEVELOPER_LINE;
  return null;
}

export function emptyRepositoriesCopy(caller: {
  canCreateRepository: boolean;
  canCreateProject: boolean;
}): string {
  if (caller.canCreateRepository)
    return 'No repositories in this Project yet. Add the first one and it lands here.';
  return caller.canCreateProject
    ? 'No repositories in this Project yet. Import an existing one, or a Developer creates one.'
    : 'No repositories in this Project yet. Developers add them.';
}

export const PROJECT_NAME_MAX = 200;

export function projectNameError(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return 'Give the Project a name.';
  if (trimmed.length > PROJECT_NAME_MAX) {
    return `Keep the name under ${PROJECT_NAME_MAX} characters.`;
  }
  return null;
}

function errorStatus(cause: unknown): number | null {
  const raw = asRecord(cause);
  return typeof raw?.status === 'number' ? raw.status : null;
}

function errorDetails(cause: unknown): Json {
  const raw = asRecord(cause);
  return asRecord(raw?.details) ?? {};
}

function errorCode(cause: unknown): string | null {
  return readOptionalString(errorDetails(cause).code);
}

const LOAD_MESSAGES: Record<number, string> = {
  401: 'Your session expired. Please sign in again.',
  403: "You do not have access to this team's Projects.",
  404: "This team's Projects are not available.",
};

export function loadErrorMessage(cause: unknown): string {
  return (
    LOAD_MESSAGES[errorStatus(cause) ?? 0] ??
    'Projects could not be loaded. Try again in a moment.'
  );
}

export const MOVE_CONFLICT_MESSAGE =
  'This repository was moved by someone else. Refresh and try again.';

const MOVE_MESSAGES: Record<number, string> = {
  400: 'Archived repositories and Projects cannot be moved.',
  403: 'Only a Product owner or admin can move repositories.',
  404: 'That Project no longer exists in this team. Refresh and try again.',
  409: MOVE_CONFLICT_MESSAGE,
};

export function moveErrorMessage(cause: unknown): string {
  return (
    MOVE_MESSAGES[errorStatus(cause) ?? 0] ??
    'The repository could not be moved. Try again in a moment.'
  );
}

export function isConflict(cause: unknown): boolean {
  return errorStatus(cause) === 409;
}

export function accessLossFrom(cause: unknown): MoveAccessLoss | null {
  if (
    errorStatus(cause) !== 409 ||
    errorCode(cause) !== 'MOVE_REVOKES_ACCESS'
  ) {
    return null;
  }
  const details = errorDetails(cause);
  const people = (Array.isArray(details.people) ? details.people : []).flatMap(
    (raw: unknown) => {
      const person = asRecord(raw);
      const label =
        readOptionalString(person?.name) ?? readOptionalString(person?.login);
      return label ? [label] : [];
    },
  );
  return {
    message:
      readOptionalString(details.message) ??
      'This move removes GitHub Write from people who are not in the other Project.',
    people,
  };
}

const CREATE_MESSAGES: Record<number, string> = {
  400: 'That name cannot be used. Check it and try again.',
  403: PROJECT_CREATE_FORBIDDEN_MESSAGE,
  409: 'A Project with that name already exists in this team.',
};

export function createErrorMessage(cause: unknown): string {
  return (
    creationRefusalMessage(cause) ??
    CREATE_MESSAGES[errorStatus(cause) ?? 0] ??
    'The Project could not be created. Try again in a moment.'
  );
}

export const DELETE_NAME_MISMATCH_MESSAGE =
  "That name doesn't match. Type it exactly to confirm.";

const DELETE_MESSAGES: Record<number, string> = {
  403: 'Only a Product owner or admin can delete this Project.',
  404: 'This Project no longer exists. Refresh and try again.',
  429: 'Too many requests. Try again in a moment.',
};

export function deleteErrorMessage(cause: unknown): string {
  const status = errorStatus(cause);
  if (status === 400 && errorCode(cause) === 'DELIVERY_PROJECT_NAME_MISMATCH') {
    return DELETE_NAME_MISMATCH_MESSAGE;
  }
  return (
    DELETE_MESSAGES[status ?? 0] ??
    'The Project could not be deleted. Try again in a moment.'
  );
}

export function isDeleteConflict(cause: unknown): boolean {
  return errorStatus(cause) === 409;
}

function readFailedRepository(
  value: unknown,
): { repositoryId: string; name: string } | null {
  const raw = asRecord(value);
  const repositoryId = readOptionalString(raw?.repositoryId);
  if (!raw || !repositoryId) return null;
  return {
    repositoryId,
    name: readOptionalString(raw.name) ?? 'that repository',
  };
}

const DELETE_PARTIAL_FALLBACK =
  'Some repositories could not be deleted. Try again in a moment.';

export function deletePartialFailure(cause: unknown): DeleteProjectFailure {
  const details = errorDetails(cause);
  return {
    code: readOptionalString(details.code) ?? '',
    message: readOptionalString(details.message) ?? DELETE_PARTIAL_FALLBACK,
    deletedRepositories: asArray(details.deletedRepositories)
      .map(readDeletedRepository)
      .filter(isPresent),
    failedRepository: readFailedRepository(details.failedRepository),
  };
}

export function deleteConfirmMatches(input: string, name: string): boolean {
  return input === name;
}

export function deleteNoticeText(outcome: DeleteProjectOutcome): string {
  return `Deleted ${outcome.name} and ${repositoryCountLabel(outcome.deletedRepositories.length)}.`;
}
