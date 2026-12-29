import type {
  AppRole,
  ProjectDriftFinding,
  ProjectDriftRepairAction,
  ProjectDriftRepairResponse,
} from '@/shared/api/contracts';
import { canManageProjectLifecycle } from './project-detail-tab-rules';

const TITLES = new Map<string, string>([
  ['ci_api_url_stale', 'CI points at an old AlphaCI address'],
  ['ci_token_missing', 'No pipeline token'],
  ['ci_token_revoked', 'Pipeline token was revoked'],
  ['branch_protection_missing', 'A branch accepts direct changes'],
  ['branch_protection_plan_required', 'Branches cannot be protected'],
  ['branch_force_push_allowed', 'A branch allows force pushes'],
  ['branch_deletion_allowed', 'A branch can be deleted'],
  ['deployment_target_metadata_missing', 'Hosting details are incomplete'],
  ['branch_metadata_missing', 'Hosting has no branch'],
  ['provider_connection_metadata_unavailable', 'Hosting is not connected'],
  ['provider_env_key_failed', 'A variable did not reach the host'],
  ['env_metadata_empty', 'No environment variables recorded'],
  ['workflow_files_missing', 'No pipeline files recorded'],
  ['project_repo_metadata_missing', 'Repository details are incomplete'],
]);

export function driftFindingTitle(
  finding: Pick<ProjectDriftFinding, 'code'>,
): string {
  return TITLES.get(finding.code) ?? finding.code;
}

const SEVERITIES: Readonly<Record<ProjectDriftFinding['severity'], string>> = {
  error: 'Problem',
  warning: 'Warning',
  info: 'Note',
};

export function driftSeverityLabel(
  finding: Pick<ProjectDriftFinding, 'severity'>,
): string {
  return SEVERITIES[finding.severity];
}

const REPAIRS = new Map<string, ProjectDriftRepairAction>([
  ['ci_api_url_stale', 'repair_ci_api_url'],
]);

export function driftRepairActionFor(
  finding: Pick<ProjectDriftFinding, 'code'>,
): ProjectDriftRepairAction | null {
  return REPAIRS.get(finding.code) ?? null;
}

export const DRIFT_REPAIR_ROLE_MESSAGE =
  'A product owner or an admin applies this repair.';

export function canRunDriftRepair(
  appRole: AppRole | null | undefined,
): boolean {
  return canManageProjectLifecycle(appRole);
}

export function driftAffectedFiles(
  finding: Pick<ProjectDriftFinding, 'details'>,
): string[] {
  const files = finding.details['files'];
  if (!Array.isArray(files)) return [];
  return files.flatMap((file: unknown) => {
    if (typeof file !== 'object' || file === null) return [];
    const { branch, path } = file as { branch?: unknown; path?: unknown };
    return typeof branch === 'string' && typeof path === 'string'
      ? [`${branch}: ${path}`]
      : [];
  });
}

export function driftPullRequestNumber(
  response: Pick<ProjectDriftRepairResponse, 'result'>,
): number | null {
  const number = response.result?.['pullRequestNumber'];
  if (typeof number === 'number' && Number.isInteger(number) && number > 0)
    return number;
  const url = response.result?.['pullRequestUrl'];
  const match =
    typeof url === 'string' ? /\/pull\/(\d+)(?:[/?#]|$)/.exec(url) : null;
  return match ? Number(match[1]) : null;
}

export function driftRepairMessage(message: string): string {
  return message
    .replace(/:?\s*https?:\/\/(?:www\.)?github\.com\/\S*/gi, '')
    .replace(/\s+([.,;])/g, '$1')
    .trim()
    .replace(/([^.!?])$/, '$1.');
}

export function driftRepairBaseBranch(
  finding: Pick<ProjectDriftFinding, 'details'>,
): string | null {
  const base = finding.details['baseBranch'];
  return typeof base === 'string' && base.length > 0 ? base : null;
}
