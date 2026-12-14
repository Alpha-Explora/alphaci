import { request } from '@/shared/api/request';

const enc = encodeURIComponent;

export interface RepoBranch {
  name: string;
  protected: boolean;
  commitSha: string;
}

export interface ProjectBranchesResponse {
  defaultBranch: string;
  branches: RepoBranch[];
  canCreateBranch: boolean;
}

export type RepoEntryType = 'file' | 'dir' | 'symlink' | 'submodule';

export interface RepoContentEntry {
  name: string;
  path: string;
  type: RepoEntryType;
  size: number;
  sha: string;
}

export interface RepoFileContent {
  name: string;
  path: string;
  size: number;
  sha: string;
  content: string | null;
  truncated: boolean;
  htmlUrl: string | null;
}

export interface RepoContentListing {
  path: string;
  ref: string;
  entries: RepoContentEntry[];
  file: RepoFileContent | null;
}

export interface WorkflowRunSummary {
  id: number;
  name: string;
  displayTitle: string;
  headBranch: string;
  headSha: string;
  event: string;
  status: string;
  conclusion: string | null;
  runNumber: number;
  runAttempt: number;
  htmlUrl: string;
  actor: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectWorkflowRunsResponse {
  repoFullName: string;
  actionsUrl: string;
  runs: WorkflowRunSummary[];
}

export interface RunStep {
  name: string;
  status: string;
  conclusion: string | null;
  number: number;
  startedAt: string | null;
  completedAt: string | null;
}

export interface RunJob {
  id: number;
  name: string;
  status: string;
  conclusion: string | null;
  startedAt: string | null;
  completedAt: string | null;
  htmlUrl: string | null;
  steps: RunStep[];
}

export type ProjectLogUnavailableReason = 'log-expired' | 'log-no-access';

export interface JobLogResponse {
  available: boolean;
  content: string;
  truncated: boolean;
  reason?: ProjectLogUnavailableReason;
}

export interface PullRequestSummary {
  number: number;
  title: string;
  state: 'open' | 'closed';
  draft: boolean;
  merged: boolean;
  htmlUrl: string;
  headRef: string;
  baseRef: string;
  author: string | null;
  authorAvatarUrl: string | null;
  createdAt: string;
  updatedAt: string;
  additions: number | null;
  deletions: number | null;
  changedFiles: number | null;
}

export interface ProjectPullRequestsResponse {
  repoFullName: string;
  pullsUrl: string;
  pullRequests: PullRequestSummary[];
}

export interface PullRequestFile {
  filename: string;
  status: string;
  additions: number;
  deletions: number;
  changes: number;
  patch: string | null;
}

const base = (projectId: string) => `/projects/${enc(projectId)}/workspace`;

export function getProjectBranches(projectId: string) {
  return request<ProjectBranchesResponse>(`${base(projectId)}/branches`);
}

export function createProjectBranch(projectId: string, branchName: string) {
  return request<{ branchName: string; sourceBranch: string }>(
    `${base(projectId)}/branches`,
    { method: 'POST', body: JSON.stringify({ branchName }) },
  );
}

export function getProjectFiles(
  projectId: string,
  params: { path?: string; ref?: string | null } = {},
) {
  const query = new URLSearchParams();
  if (params.path) query.set('path', params.path);
  if (params.ref) query.set('ref', params.ref);
  const suffix = query.toString() ? `?${query.toString()}` : '';
  return request<RepoContentListing>(`${base(projectId)}/files${suffix}`);
}

export interface RepoPathCommit {
  sha: string;
  shortSha: string;
  message: string;
  committedAt: string;
  authorLogin: string | null;
  authorName: string | null;
  authorAvatarUrl: string | null;
}

export interface RepoFileCommits {
  path: string;
  ref: string;
  latest: RepoPathCommit | null;
  totalCommits: number | null;
  entries: Record<string, RepoPathCommit | null>;
}

export function getProjectFileCommits(
  projectId: string,
  params: { path: string; ref: string },
) {
  const query = new URLSearchParams({ ref: params.ref });
  if (params.path) query.set('path', params.path);
  return request<RepoFileCommits>(
    `${base(projectId)}/files/commits?${query.toString()}`,
  );
}

export function getProjectWorkflowRuns(
  projectId: string,
  branch?: string | null,
) {
  const suffix = branch ? `?branch=${enc(branch)}` : '';
  return request<ProjectWorkflowRunsResponse>(
    `${base(projectId)}/runs${suffix}`,
  );
}

export function getProjectRunJobs(projectId: string, runId: number) {
  return request<RunJob[]>(`${base(projectId)}/runs/${runId}/jobs`);
}

export function getProjectJobLog(projectId: string, jobId: number) {
  return request<JobLogResponse>(`${base(projectId)}/jobs/${jobId}/logs`);
}

export function getProjectPullRequests(
  projectId: string,
  state: 'open' | 'closed' | 'all' = 'all',
) {
  return request<ProjectPullRequestsResponse>(
    `${base(projectId)}/pull-requests?state=${state}`,
  );
}

export function getProjectPullRequestFiles(
  projectId: string,
  pullNumber: number,
) {
  return request<PullRequestFile[]>(
    `${base(projectId)}/pull-requests/${pullNumber}/files`,
  );
}

export interface ProjectRunFailureEntry {
  jobId: number;
  jobName: string;
  stepName?: string;
  jobUrl?: string;
  lines: string[];
  truncated: boolean;
  foundErrorMarker: boolean;
  reason?: ProjectLogUnavailableReason;
  hint?: string;
}

export interface RunFailureLogResponse {
  available: boolean;
  reason?: 'no-failed-job' | ProjectLogUnavailableReason;
  jobId?: number;
  jobName?: string;
  stepName?: string;
  jobUrl?: string;
  lines?: string[];
  truncated?: boolean;
  foundErrorMarker?: boolean;
  hint?: string;
  failures?: ProjectRunFailureEntry[];
  omittedFailures?: number;
}

export function getProjectRunFailureLog(projectId: string, runId: number) {
  return request<RunFailureLogResponse>(
    `/projects/${projectId}/workspace/runs/${String(runId)}/failure-log`,
  );
}

export interface CheckAnnotation {
  path: string;
  line: number | null;
  level: string;
  title: string | null;
  message: string;
}

export interface PullRequestCheck {
  name: string;
  status: string;
  conclusion: string | null;
  detailsUrl: string | null;
  startedAt: string | null;
  completedAt: string | null;
  id?: number | null;
  kind?: 'check-run' | 'status';
  workflowName?: string | null;
  event?: string | null;
  jobId?: number | null;
  title?: string | null;
  summary?: string | null;
  description?: string | null;
  annotations?: CheckAnnotation[];
}

export interface PullRequestDetail extends PullRequestSummary {
  mergeable: boolean | null;
  mergeableState: string;
  headSha: string;
  body: string | null;
}

export interface PullRequestDetailResponse {
  repoFullName: string;
  pullRequest: PullRequestDetail;
  checks: PullRequestCheck[];
  viewerIsAuthor: boolean;
  conflicts?: PullRequestConflicts | null;
}

export interface PullRequestConflicts {
  files: Array<{ path: string; headChanges: number; baseChanges: number }>;
  truncated: boolean;
}

export interface PullRequestMergeResponse {
  merged: boolean;
  message: string;
  sha: string | null;
}

export function getProjectPullRequestDetail(
  projectId: string,
  pullNumber: number,
) {
  return request<PullRequestDetailResponse>(
    `${base(projectId)}/pull-requests/${pullNumber}`,
  );
}

export function mergeProjectPullRequest(
  projectId: string,
  pullNumber: number,
  method: 'merge' | 'squash' | 'rebase' = 'merge',
) {
  return request<PullRequestMergeResponse>(
    `${base(projectId)}/pull-requests/${pullNumber}/merge`,
    { method: 'POST', body: JSON.stringify({ method }) },
  );
}

export interface ComparisonCommit {
  sha: string;
  headline: string;
  author: string | null;
  authoredAt: string | null;
}

export interface BranchComparison {
  status: 'ahead' | 'behind' | 'diverged' | 'identical';
  aheadBy: number;
  behindBy: number;
  totalCommits: number;
  commits: ComparisonCommit[];
  files: PullRequestFile[];
  filesTruncated: boolean;
}

export interface BranchComparisonResponse {
  repoFullName: string;
  base: string;
  head: string;
  comparison: BranchComparison;
  existingPullRequest: PullRequestSummary | null;
}

export interface CreatePullRequestInput {
  base: string;
  head: string;
  title: string;
  body?: string;
  draft?: boolean;
}

export type CreatePullRequestResponse =
  | { created: true; pullRequest: PullRequestSummary }
  | { created: false; message: string };

const workspaceUrl = base;

export function compareProjectBranches(
  projectId: string,
  base: string,
  head: string,
) {
  const query = new URLSearchParams({ base, head });
  return request<BranchComparisonResponse>(
    `${workspaceUrl(projectId)}/compare?${query.toString()}`,
  );
}

export function createProjectPullRequest(
  projectId: string,
  input: CreatePullRequestInput,
) {
  return request<CreatePullRequestResponse>(
    `${workspaceUrl(projectId)}/pull-requests`,
    { method: 'POST', body: JSON.stringify(input) },
  );
}
