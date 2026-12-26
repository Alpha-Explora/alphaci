import {
  REPOSITORY_CREATE_FORBIDDEN_MESSAGE,
  canCreateProjectFolder,
  canCreateRepositoryInProject,
  canImportRepository,
  creationRefusalMessage,
  repositoryRequiresProject,
} from '@/features/groups';
import type { AppRole } from '@/shared/api/contracts';
import { ApiError } from '@/shared/api/request';

import { formatApiError } from './workflow-studio-rules';

export interface StudioCreateGates {
  canCreateRepositories: boolean;
  canCreateProjects: boolean;
  canImportRepositories: boolean;
  existingRepoAllowed: boolean;
}

export function studioCreateGates(
  appRole: AppRole | null | undefined,
  guest: boolean,
): StudioCreateGates {
  return {
    canCreateRepositories: canCreateRepositories(appRole, guest),
    canCreateProjects: !guest && canCreateProjectFolder(appRole),
    canImportRepositories: !guest && canImportRepository(appRole),
    existingRepoAllowed: guest || !repositoryRequiresProject(appRole),
  };
}

export function canCreateRepositories(
  appRole: AppRole | null | undefined,
  guest = false,
): boolean {
  return guest || canCreateRepositoryInProject(appRole);
}

export const REPOSITORY_CREATE_ROLE_NOTE = REPOSITORY_CREATE_FORBIDDEN_MESSAGE;

const ROLE_GATE_MESSAGES: Readonly<Record<string, string>> = {
  project_role_forbidden: 'Your role cannot create or onboard repositories.',
  repo_not_accessible:
    'ALPHACI cannot access that repository with your GitHub account. Check the name and your access, then try again.',
  main_pr_restricted:
    'Pull requests into main are restricted to the PO Studio promotion flow.',
  pr_base_branch_missing:
    'This repository has no dev or uat branch to open the setup pull request against. Create one, then try again.',
  installation_not_accessible:
    'You do not have access to that GitHub installation.',
};

const SIGN_IN_AGAIN = 'Your GitHub session expired. Sign in again, then retry.';
const GITHUB_UNREACHABLE =
  'GitHub could not be reached just now. Try again in a moment.';

function errorCode(error: unknown): string {
  if (!(error instanceof ApiError)) return '';
  const body = error.details;
  if (typeof body !== 'object' || body === null || !('code' in body)) return '';
  const { code } = body as { code: unknown };
  return typeof code === 'string' ? code.toLowerCase() : '';
}

export function roleGateErrorMessage(error: unknown, fallback: string): string {
  const known =
    creationRefusalMessage(error) ?? ROLE_GATE_MESSAGES[errorCode(error)];
  if (known) return known;
  if (error instanceof ApiError) {
    if (error.status === 401) return SIGN_IN_AGAIN;
    if (error.status === 502) return GITHUB_UNREACHABLE;
  }
  return formatApiError(error, fallback);
}
