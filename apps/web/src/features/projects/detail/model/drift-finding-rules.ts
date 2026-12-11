import type {
  AppRole,
  ProjectDriftFinding,
  ProjectDriftRepairAction,
  ProjectDriftRepairResponse,
} from '@/shared/api/contracts';
import { canManageProjectLifecycle } from './project-detail-tab-rules';

const TITLES = new Map<string, string>([
  ['ci_api_url_stale', 'CI points at an old AlphaCI address'],
]);

export function driftFindingTitle(
  finding: Pick<ProjectDriftFinding, 'code'>,
): string {
  return TITLES.get(finding.code) ?? finding.code;
}

const REPAIRS = new Map<string, ProjectDriftRepairAction>([
  ['ci_api_url_stale', 'repair_ci_api_url'],
]);

export function driftRepairActionFor(
  finding: Pick<ProjectDriftFinding, 'code'>,
): ProjectDriftRepairAction | null {
  return REPAIRS.get(finding.code) ?? null;
}

export const DRIFT_REPAIR_LEAD_ONLY_MESSAGE =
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
