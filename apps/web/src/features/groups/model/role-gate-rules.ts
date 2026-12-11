import type { AppRole } from '@/shared/api/contracts';
import { ApiError } from '@/shared/api/request';

const CONFIGURATION_WRITE_ROLES: ReadonlySet<AppRole> = new Set<AppRole>([
  'member',
  'admin',
]);

export function canWriteRepositoryConfiguration(
  appRole: AppRole | null | undefined,
): boolean {
  return appRole != null && CONFIGURATION_WRITE_ROLES.has(appRole);
}

export const CONFIGURATION_ROLE_NOTE =
  'Developers and admins can add or delete variables and secrets.';

const MESSAGES: Readonly<Record<string, string>> = {
  env_vars_role_forbidden:
    'Developers and admins can change repository variables and secrets.',
  assignment_role_not_allowed:
    'Only Developers are assigned repositories; QA and leads already see every repository in the team.',
};

function errorCode(cause: unknown): string {
  if (!(cause instanceof ApiError)) return '';
  const body = cause.details;
  if (typeof body !== 'object' || body === null || !('code' in body)) return '';
  const { code } = body as { code: unknown };
  return typeof code === 'string' ? code.toLowerCase() : '';
}

export function roleGateMessage(cause: unknown): string | null {
  return MESSAGES[errorCode(cause)] ?? null;
}
