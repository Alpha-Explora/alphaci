import type {
  QaDefectSeverity,
  QaRunItem,
  QaRunItemStatus,
  QaRunStatus,
  QaCommitSource,
  QaVerdict,
} from './qa-run-types';
import type {
  QaReport,
  QaReportSignoffEntry,
  QaReportSummary,
} from './qa-report-types';
import { severityLabel, verdictLabel, type QaTone } from './qa-run-rules';

export function reportSeverityLabel(severity: QaDefectSeverity | null): string {
  return severity ? severityLabel(severity) : 'Unrated';
}

export function reportVerdictLabel(verdict: QaVerdict | null): string {
  return verdict ? verdictLabel(verdict) : 'Not signed off';
}

const VERDICT_TONES: Record<QaVerdict, QaTone> = {
  APPROVED: 'success',
  CONDITIONAL: 'warning',
  REJECTED: 'danger',
};

export function reportVerdictTone(verdict: QaVerdict | null): QaTone {
  return verdict ? (VERDICT_TONES[verdict] ?? 'neutral') : 'neutral';
}

const RUN_STATUS_LABELS: Record<QaRunStatus, string> = {
  open: 'Open',
  signed_off: 'Signed off',
};

export function runStatusLabel(status: QaRunStatus): string {
  return RUN_STATUS_LABELS[status] ?? status;
}

const COMMIT_SOURCE_LABELS: Record<QaCommitSource, string> = {
  deployment: 'Deployed',
  branch_head: 'Branch head',
};

export function commitSourceShortLabel(
  source: QaCommitSource | null | undefined,
): string {
  return source ? (COMMIT_SOURCE_LABELS[source] ?? source) : '';
}

export function actorLabel(
  actor: { login: string } | null | undefined,
): string {
  return actor?.login ? `@${actor.login}` : 'Unknown';
}

export function reportStateLabel(frozen: boolean): string {
  return frozen ? 'Frozen at sign-off' : 'Live — not signed off';
}

function part(
  parts: Intl.DateTimeFormatPart[],
  type: Intl.DateTimeFormatPartTypes,
): string {
  return parts.find((entry) => entry.type === type)?.value ?? '';
}

export function formatReportDate(
  iso: string | null | undefined,
  timeZone?: string,
): string {
  const at = iso ? Date.parse(iso) : Number.NaN;
  if (Number.isNaN(at)) return '—';
  const parts = new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
    timeZoneName: 'short',
  }).formatToParts(new Date(at));
  const date = `${part(parts, 'year')}-${part(parts, 'month')}-${part(parts, 'day')}`;
  const time = `${part(parts, 'hour')}:${part(parts, 'minute')}`;
  return `${date} ${time} ${part(parts, 'timeZoneName')}`.trim();
}

export function percentFloor(part: number, total: number): number {
  if (
    !Number.isFinite(part) ||
    !Number.isFinite(total) ||
    total <= 0 ||
    part <= 0
  )
    return 0;
  return Math.min(
    100,
    Math.floor((Math.trunc(part) * 100) / Math.trunc(total)),
  );
}

export function completionLabel(
  summary: Pick<QaReportSummary, 'passed' | 'totalItems'>,
): string {
  const percent = percentFloor(summary.passed, summary.totalItems);
  return `${summary.passed} / ${summary.totalItems} passed (${percent}%)`;
}

const SUMMARY_FIELDS: ReadonlyArray<[QaRunItemStatus, keyof QaReportSummary]> =
  [
    ['passed', 'passed'],
    ['failed', 'failed'],
    ['blocked', 'blocked'],
    ['returned_to_dev', 'returnedToDev'],
    ['in_progress', 'inProgress'],
    ['pending', 'pending'],
  ];

export function summaryBreakdown(
  summary: QaReportSummary,
): Array<{ status: QaRunItemStatus; count: number }> {
  return SUMMARY_FIELDS.map(([status, field]) => ({
    status,
    count: Number(summary[field]) || 0,
  })).filter((entry) => entry.count > 0);
}

export function orderedItems(items: ReadonlyArray<QaRunItem>): QaRunItem[] {
  return [...items].sort((a, b) => a.position - b.position);
}

export function previousSignoffs(
  history: ReadonlyArray<QaReportSignoffEntry>,
): QaReportSignoffEntry[] {
  return history
    .filter((entry) => entry.supersededAt !== null)
    .sort((a, b) => Date.parse(a.signedAt) - Date.parse(b.signedAt));
}

export function sanitizeFilenamePart(value: string | null | undefined): string {
  const cleaned = (value ?? '')
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[.-]+/, '')
    .replace(/-$/, '');
  return cleaned || 'unknown';
}

function repoName(repoFullName: string): string {
  return repoFullName.split('/').pop() || repoFullName;
}

export function reportBaseName(
  report: Pick<QaReport, 'project' | 'run'>,
): string {
  const repo = sanitizeFilenamePart(
    report.project.repoFullName
      ? repoName(report.project.repoFullName)
      : report.project.name,
  );
  const branch = sanitizeFilenamePart(report.run.branch);
  const sha = sanitizeFilenamePart(report.run.commitSha?.slice(0, 7));
  return `QA-Report-${repo}-${branch}-${sha}`;
}

export function reportFilename(
  report: Pick<QaReport, 'project' | 'run'>,
  extension: 'json' | 'md' | 'pdf' | 'xlsx',
): string {
  return `${reportBaseName(report)}.${extension}`;
}

export function reportPageHref(
  projectId: string,
  runId: string,
  options: { print?: boolean } = {},
): string {
  const path = `/projects/${encodeURIComponent(projectId)}/qa/report/${encodeURIComponent(runId)}`;
  return options.print ? `${path}?print=1` : path;
}

export function qaStudioHref(projectId: string): string {
  return `/projects/${encodeURIComponent(projectId)}#qa`;
}

function errorStatus(cause: unknown): number | null {
  if (typeof cause !== 'object' || cause === null) return null;
  const status = (cause as { status?: unknown }).status;
  return typeof status === 'number' ? status : null;
}

export interface QaReportErrorCopy {
  title: string;
  text: string;
  signIn: boolean;
}

export function reportErrorCopy(cause: unknown): QaReportErrorCopy {
  const status = errorStatus(cause);
  if (status === 403) {
    return {
      title: 'You do not have access to this report',
      text: 'Ask the Project owner for access.',
      signIn: false,
    };
  }
  if (status === 404) {
    return {
      title: 'This report is not available',
      text: 'The QA run may have been removed, or you no longer have access to its project.',
      signIn: false,
    };
  }
  if (status === 401) {
    return {
      title: 'Sign in to view this report',
      text: 'Your session has ended.',
      signIn: true,
    };
  }
  return {
    title: 'The report did not load',
    text: 'Something went wrong while building it. Try again in a moment.',
    signIn: false,
  };
}

export const XLSX_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export function exportErrorMessage(
  action: 'copy-fetch' | 'copy-clipboard' | 'download' | 'download-excel',
  cause: unknown,
): string {
  if (errorStatus(cause) === 404)
    return "This run's report is not available any more. Reload the run.";
  if (action === 'copy-clipboard') {
    return 'Your browser blocked clipboard access, so nothing was copied. Allow clipboard access for this site, or use Download JSON.';
  }
  if (action === 'copy-fetch')
    return 'The Markdown report could not be fetched. Try again in a moment.';
  if (action === 'download-excel')
    return 'The Excel report could not be downloaded. Try again in a moment.';
  return 'The JSON report could not be downloaded. Try again in a moment.';
}
