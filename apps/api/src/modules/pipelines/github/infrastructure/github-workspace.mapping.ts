import type {
  GitHubContentEntry,
  GitHubContentEntryType,
  GitHubContentListing,
  GitHubPullRequestFile,
  GitHubPullRequestDetail,
  GitHubPullRequestSummary,
} from './github-workspace.types';
import type {
  GitHubBranchComparison,
  GitHubCheckAnnotation,
  GitHubComparisonCommit,
  GitHubPullRequestCheck,
} from '#kernel/ports/github.port';
import { parseJson } from '#kernel/text/json';
import { z } from 'zod';

export const MAX_FILE_BYTES = 512 * 1024;

export interface GitHubContentsRow {
  name?: string;
  path?: string;
  type?: string;
  size?: number;
  sha?: string;
  content?: string;
  encoding?: string;
  html_url?: string;
}

function toContentEntry(row: GitHubContentsRow): GitHubContentEntry {
  return {
    name: row.name ?? '',
    path: row.path ?? '',
    type: (row.type ?? 'file') as GitHubContentEntryType,
    size: row.size ?? 0,
    sha: row.sha ?? '',
  };
}

function compareContentEntries(
  a: GitHubContentEntry,
  b: GitHubContentEntry,
): number {
  if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
  return a.name.localeCompare(b.name);
}

export function mapContentEntries(
  payload: readonly GitHubContentsRow[],
): GitHubContentEntry[] {
  return payload.map(toContentEntry).sort(compareContentEntries);
}

export function toFileListing(
  row: GitHubContentsRow,
  cleanPath: string,
  ref: string,
): GitHubContentListing {
  const size = row.size ?? 0;
  const tooLarge = size > MAX_FILE_BYTES;
  const decoded =
    !tooLarge && row.content && row.encoding === 'base64'
      ? Buffer.from(row.content, 'base64')
      : null;
  const isText = decoded !== null && !decoded.includes(0);

  return {
    path: row.path ?? cleanPath,
    ref,
    entries: [],
    file: {
      name: row.name ?? cleanPath,
      path: row.path ?? cleanPath,
      size,
      sha: row.sha ?? '',
      content: isText && decoded ? decoded.toString('utf8') : null,
      truncated: tooLarge || !isText,
      htmlUrl: row.html_url ?? null,
    },
  };
}

export interface GitHubPullRequestRow {
  number: number;
  title?: string;
  state?: string;
  draft?: boolean;
  merged_at?: string | null;
  html_url?: string;
  head?: { ref?: string; sha?: string };
  base?: { ref?: string };
  body?: string | null;
  mergeable?: boolean | null;
  mergeable_state?: string;
  user?: { login?: string; avatar_url?: string };
  created_at?: string;
  updated_at?: string;
  additions?: number;
  deletions?: number;
  changed_files?: number;
}

export interface GitHubPullRequestFileRow {
  filename?: string;
  status?: string;
  additions?: number;
  deletions?: number;
  changes?: number;
  patch?: string;
}

export function toPullRequestSummary(
  pr: GitHubPullRequestRow,
): GitHubPullRequestSummary {
  return {
    number: pr.number,
    title: pr.title ?? '',
    state: pr.state === 'closed' ? 'closed' : 'open',
    draft: pr.draft === true,
    merged: pr.merged_at != null,
    htmlUrl: pr.html_url ?? '',
    headRef: pr.head?.ref ?? '',
    baseRef: pr.base?.ref ?? '',
    author: pr.user?.login ?? null,
    authorAvatarUrl: pr.user?.avatar_url ?? null,
    createdAt: pr.created_at ?? '',
    updatedAt: pr.updated_at ?? '',
    additions: pr.additions ?? null,
    deletions: pr.deletions ?? null,
    changedFiles: pr.changed_files ?? null,
  };
}

export function toPullRequestDetail(
  pr: GitHubPullRequestRow,
): GitHubPullRequestDetail {
  return {
    ...toPullRequestSummary(pr),
    mergeable: pr.mergeable ?? null,
    mergeableState: pr.mergeable_state ?? 'unknown',
    headSha: pr.head?.sha ?? '',
    body: pr.body ?? null,
  };
}

export function toPullRequestFile(
  file: GitHubPullRequestFileRow,
): GitHubPullRequestFile {
  return {
    filename: file.filename ?? '',
    status: file.status ?? 'modified',
    additions: file.additions ?? 0,
    deletions: file.deletions ?? 0,
    changes: file.changes ?? 0,
    patch: file.patch ?? null,
  };
}

export const COMPARE_FILE_LIMIT = 300;

export interface GitHubCompareRow {
  status?: string;
  ahead_by?: number;
  behind_by?: number;
  total_commits?: number;
  commits?: {
    sha?: string;
    commit?: {
      message?: string;
      author?: { name?: string; date?: string } | null;
    };
    author?: { login?: string } | null;
  }[];
  files?: GitHubPullRequestFileRow[];
}

const COMPARE_STATUSES: ReadonlyArray<GitHubBranchComparison['status']> = [
  'ahead',
  'behind',
  'diverged',
  'identical',
];

export function toBranchComparison(
  row: GitHubCompareRow,
): GitHubBranchComparison {
  const files = (row.files ?? []).map((file) => toPullRequestFile(file));
  const status = COMPARE_STATUSES.find((value) => value === row.status);

  return {
    status: status ?? 'diverged',
    aheadBy: row.ahead_by ?? 0,
    behindBy: row.behind_by ?? 0,
    totalCommits: row.total_commits ?? 0,
    commits: (row.commits ?? []).map((commit) => toComparisonCommit(commit)),
    files,
    filesTruncated: files.length >= COMPARE_FILE_LIMIT,
  };
}

function toComparisonCommit(
  commit: NonNullable<GitHubCompareRow['commits']>[number],
): GitHubComparisonCommit {
  return {
    sha: commit.sha ?? '',
    headline: (commit.commit?.message ?? '').split('\n')[0] ?? '',
    author: commit.author?.login ?? commit.commit?.author?.name ?? null,
    authoredAt: commit.commit?.author?.date ?? null,
  };
}

export function encodeRef(ref: string): string {
  return encodeURIComponent(ref).replace(/%2F/gi, '/');
}

const GitHubValidationBodySchema = z.looseObject({
  message: z.string().optional(),
  errors: z
    .array(
      z.looseObject({
        message: z.string().optional(),
        field: z.string().optional(),
        code: z.string().optional(),
      }),
    )
    .optional(),
});

export function validationMessage(text: string): string {
  let parsed: z.output<typeof GitHubValidationBodySchema>;
  try {
    parsed = parseJson(GitHubValidationBodySchema, text, 'GitHub 422 body');
  } catch {
    return text.slice(0, 300) || 'GitHub rejected the request.';
  }

  const details = (parsed.errors ?? [])
    .map(
      (error) =>
        error.message ??
        (error.field ? `${error.field} is ${error.code ?? 'invalid'}` : ''),
    )
    .filter((sentence) => sentence.length > 0);

  if (details.length > 0) return details.join(' ');
  return parsed.message ?? 'GitHub rejected the request.';
}

export function userWriteRefusal(
  status: number,
  rateLimited: boolean,
  repoFullName: string,
): string | null {
  if (status === 401) {
    return 'GitHub no longer accepts your sign-in, which happens when it has been revoked or replaced by a newer one. Sign out and sign in again, then retry.';
  }
  if ((status === 403 && !rateLimited) || status === 404) {
    return `Your GitHub account does not have write access to ${repoFullName}. Ask your Product owner to add you to this Project as a Developer. If ALPHACI did not create this repository, a repository admin has to grant access on GitHub.`;
  }
  return null;
}

const CHECK_SUMMARY_MAX_CHARS = 500;
export const ACTIONS_APP_SLUG = 'github-actions';
export const MAX_ANNOTATIONS_PER_CHECK = 10;
export const MAX_ANNOTATED_CHECKS = 10;

export interface GitHubCheckRunRow {
  id?: number;
  name?: string;
  status?: string;
  conclusion?: string | null;
  details_url?: string | null;
  started_at?: string | null;
  completed_at?: string | null;
  app?: { slug?: string } | null;
  check_suite?: { id?: number } | null;
  output?: { title?: string | null; summary?: string | null } | null;
}

export interface GitHubCommitStatusRow {
  context?: string;
  state?: string;
  description?: string | null;
  target_url?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface GitHubAnnotationRow {
  path?: string;
  start_line?: number | null;
  annotation_level?: string;
  title?: string | null;
  message?: string;
}

export interface GitHubCheckSuiteRunRow {
  name?: string | null;
  event?: string | null;
  check_suite_id?: number | null;
}

export interface CheckWorkflowInfo {
  workflowName: string | null;
  event: string | null;
}

export function indexWorkflowRunsByCheckSuite(
  runs: readonly GitHubCheckSuiteRunRow[],
): Map<number, CheckWorkflowInfo> {
  const bySuite = new Map<number, CheckWorkflowInfo>();
  for (const run of runs) {
    if (run.check_suite_id == null || bySuite.has(run.check_suite_id)) continue;
    bySuite.set(run.check_suite_id, {
      workflowName: run.name ?? null,
      event: run.event ?? null,
    });
  }
  return bySuite;
}

function truncateSummary(text: string | null | undefined): string | null {
  const trimmed = text?.trim();
  if (!trimmed) return null;
  return trimmed.length > CHECK_SUMMARY_MAX_CHARS
    ? `${trimmed.slice(0, CHECK_SUMMARY_MAX_CHARS)}...`
    : trimmed;
}

export function toCheckRunCheck(
  row: GitHubCheckRunRow,
  workflows: ReadonlyMap<number, CheckWorkflowInfo>,
): GitHubPullRequestCheck {
  const fromActions = row.app?.slug === ACTIONS_APP_SLUG;
  const suiteId = row.check_suite?.id;
  const workflow =
    fromActions && suiteId != null ? workflows.get(suiteId) : undefined;

  return {
    name: row.name ?? 'check',
    status: row.status ?? 'unknown',
    conclusion: row.conclusion ?? null,
    detailsUrl: row.details_url ?? null,
    startedAt: row.started_at ?? null,
    completedAt: row.completed_at ?? null,
    id: row.id ?? null,
    kind: 'check-run',
    workflowName: workflow?.workflowName ?? null,
    event: workflow?.event ?? null,
    jobId: fromActions && row.id != null ? row.id : null,
    title: row.output?.title?.trim() || null,
    summary: truncateSummary(row.output?.summary),
    description: null,
  };
}

export function toStatusCheck(
  row: GitHubCommitStatusRow,
): GitHubPullRequestCheck {
  const state = row.state ?? 'unknown';
  return {
    name: row.context ?? 'status',
    status: state === 'pending' ? 'in_progress' : 'completed',
    conclusion: state === 'pending' ? null : state,
    detailsUrl: row.target_url ?? null,
    startedAt: row.created_at ?? null,
    completedAt: row.updated_at ?? null,
    id: null,
    kind: 'status',
    workflowName: null,
    event: null,
    jobId: null,
    title: null,
    summary: null,
    description: row.description?.trim() || null,
  };
}

export function isFailedCheck(check: GitHubPullRequestCheck): boolean {
  return (
    check.kind === 'check-run' &&
    check.id != null &&
    (check.conclusion === 'failure' || check.conclusion === 'timed_out')
  );
}

export function toCodeAnnotations(
  rows: readonly GitHubAnnotationRow[],
): GitHubCheckAnnotation[] {
  const seen = new Set<string>();
  const kept: GitHubCheckAnnotation[] = [];

  for (const row of rows) {
    if (!row.path || !row.message) continue;
    if (row.path.startsWith('.github')) continue;
    if (row.message.includes('Process completed with exit code')) continue;

    const key = `${row.path}:${String(row.start_line ?? '')}:${row.message}`;
    if (seen.has(key)) continue;
    seen.add(key);

    kept.push({
      path: row.path,
      line: row.start_line ?? null,
      level: row.annotation_level ?? 'failure',
      title: row.title ?? null,
      message: row.message,
    });
    if (kept.length >= MAX_ANNOTATIONS_PER_CHECK) break;
  }

  return kept;
}
