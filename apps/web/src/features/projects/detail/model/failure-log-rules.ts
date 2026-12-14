import type {
  ProjectRunFailureEntry,
  RunFailureLogResponse,
} from '@/shared/api/contracts';

export type LogUnavailableReason =
  'no-failed-job' | 'log-expired' | 'log-no-access';

export type FailureEntry = ProjectRunFailureEntry;

export type ReadableFailureLog = RunFailureLogResponse;

export function omittedFailuresLabel(
  log: Pick<ReadableFailureLog, 'omittedFailures'>,
): string | null {
  const count = log.omittedFailures;
  if (typeof count !== 'number' || count <= 0) return null;
  return `+${String(count)} more failed ${count === 1 ? 'job' : 'jobs'}`;
}

export function failureForJob(
  log: ReadableFailureLog | null,
  jobId: number,
): FailureEntry | null {
  return log?.failures.find((entry) => entry.jobId === jobId) ?? null;
}

const UNAVAILABLE: Record<LogUnavailableReason, string> = {
  'log-expired': 'This log has expired (GitHub keeps logs for 90 days).',
  'log-no-access':
    "ALPHACI can't read this log: its GitHub connection has no access to Actions logs for this repository. Ask an admin to check the GitHub App's Actions permission.",
  'no-failed-job':
    'No job in this run reported a failure, which usually means the workflow was rejected before any job started.',
};

export function logUnavailableMessage(
  reason: LogUnavailableReason | undefined,
): string {
  return UNAVAILABLE[reason ?? 'log-expired'];
}

export function jobLogReady(jobStatus: string): boolean {
  return jobStatus === 'completed';
}

export function jobLogPendingMessage(jobStatus: string): string {
  const state =
    jobStatus === 'in_progress' ? 'is still running' : 'has not started yet';
  return `GitHub only provides a job's log once the job finishes, and this job ${state}. It appears here when the job is done.`;
}

const ERROR_MARKER = '##[error]';
const EXIT_CODE_ONLY = /^Process completed with exit code \d+\.?$/;
const PREVIEW_LINES = 3;

function stripMarker(line: string): string {
  return line.replace(ERROR_MARKER, '').trim();
}

export function failurePreview(lines: readonly string[]): string[] {
  const errors = lines
    .filter((line) => line.includes(ERROR_MARKER))
    .map(stripMarker)
    .filter((line) => line !== '' && !EXIT_CODE_ONLY.test(line));
  if (errors.length > 0) return errors.slice(-PREVIEW_LINES);

  const lastMarker = lines
    .map((line) => line.includes(ERROR_MARKER))
    .lastIndexOf(true);
  const before = (lastMarker === -1 ? lines : lines.slice(0, lastMarker))
    .map((line) => line.trim())
    .filter((line) => line !== '');
  if (before.length > 0) return before.slice(-PREVIEW_LINES);
  return lastMarker === -1 ? [] : [stripMarker(lines[lastMarker] ?? '')];
}
