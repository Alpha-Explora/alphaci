import {
  canCreateProjectFolder,
  canCreateRepository,
  repositoryCreateRequiresProject,
} from '@alphaci/persona-rules';
import type { AppRole } from '@/shared/api/contracts';

type Role = AppRole | null | undefined;

export { canCreateProjectFolder };

export const canCreateRepositoryInProject = canCreateRepository;

export function canCreateRepositoryWithoutProject(appRole: Role): boolean {
  return (
    canCreateRepository(appRole) && !repositoryCreateRequiresProject(appRole)
  );
}

export const repositoryRequiresProject = repositoryCreateRequiresProject;

export function resolveCanCreateProject(
  serverFlag: unknown,
  appRole: Role,
): boolean {
  if (typeof serverFlag === 'boolean') return serverFlag;
  return canCreateProjectFolder(appRole);
}

export function resolveCanCreateRepository(
  serverFlag: unknown,
  appRole: Role,
): boolean {
  if (typeof serverFlag === 'boolean') return serverFlag;
  return canCreateRepositoryInProject(appRole);
}

const FEATURELESS_REPOSITORY_CREATORS: ReadonlyArray<AppRole> = ['admin'];

export function readFeatureCount(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
    ? value
    : null;
}

export function repositoryBlockedByFeatures(
  appRole: Role,
  featureCount: number | null,
): boolean {
  const exempt =
    appRole != null && FEATURELESS_REPOSITORY_CREATORS.includes(appRole);
  return featureCount === 0 && !exempt;
}

export const PROJECT_CREATE_FORBIDDEN_MESSAGE =
  'Product owners create Projects.';
export const REPOSITORY_CREATE_FORBIDDEN_MESSAGE =
  'Developers create repositories inside a Project.';
export const PROJECT_REQUIRED_MESSAGE =
  'Choose the Project this repository belongs to.';
export const NO_PROJECT_YET_MESSAGE =
  "Your Product owner hasn't created a Project yet.";
export const PROJECT_FEATURES_REQUIRED_MESSAGE =
  'Waiting for your Product owner to add the first Feature.';

const CREATION_MESSAGES: Readonly<Record<string, string>> = {
  PROJECT_CREATE_FORBIDDEN: PROJECT_CREATE_FORBIDDEN_MESSAGE,
  REPOSITORY_CREATE_FORBIDDEN: REPOSITORY_CREATE_FORBIDDEN_MESSAGE,
  PROJECT_REQUIRED: PROJECT_REQUIRED_MESSAGE,
  PROJECT_FEATURES_REQUIRED: PROJECT_FEATURES_REQUIRED_MESSAGE,
  WORKSPACE_MEMBERSHIP_REQUIRED: 'You are not a member of the selected group.',
  GITHUB_ORGANIZATION_REQUIRED:
    'Choose a GitHub organization with an AlphaCI App installation, or ask your administrator to configure the organization for repository creation.',
};

function errorCode(cause: unknown): string {
  if (typeof cause !== 'object' || cause === null) return '';
  const details = (cause as { details?: unknown }).details;
  if (typeof details !== 'object' || details === null) return '';
  const code = (details as { code?: unknown }).code;
  return typeof code === 'string' ? code.toUpperCase() : '';
}

export function creationRefusalMessage(cause: unknown): string | null {
  return CREATION_MESSAGES[errorCode(cause)] ?? null;
}
