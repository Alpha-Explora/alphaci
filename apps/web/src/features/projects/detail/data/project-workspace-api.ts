import type {
  BranchComparisonResponse,
  CreatePullRequestInput,
  CreatePullRequestResponse,
  JobLogResponse,
  ProjectBranchesResponse,
  ProjectPullRequestsResponse,
  ProjectWorkflowRunsResponse,
  PullRequestDetailResponse,
  PullRequestFile,
  PullRequestMergeResponse,
  PullRequestReview,
  PullRequestReviewInput,
  RepoContentListing,
  RepoFileCommits,
  RunFailureLogResponse,
  RunJob,
} from '@/shared/api/contracts';
import { request } from '@/shared/api/request';

export type {
  BranchComparison,
  BranchComparisonResponse,
  CheckAnnotation,
  ComparisonCommit,
  CreatePullRequestInput,
  CreatePullRequestResponse,
  JobLogResponse,
  ProjectBranchesResponse,
  ProjectLogUnavailableReason,
  ProjectPullRequestsResponse,
  ProjectRunFailureEntry,
  ProjectWorkflowRunsResponse,
  PullRequestCheck,
  PullRequestConflicts,
  PullRequestDetail,
  PullRequestDetailResponse,
  PullRequestFile,
  PullRequestMergeResponse,
  PullRequestReview,
  PullRequestReviewInput,
  PullRequestSummary,
  RepoBranch,
  RepoContentEntry,
  RepoContentListing,
  RepoEntryType,
  RepoFileCommits,
  RepoFileContent,
  RepoPathCommit,
  RunFailureLogResponse,
  RunJob,
  RunStep,
  WorkflowRunSummary,
} from '@/shared/api/contracts';

const enc = encodeURIComponent;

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

export function getProjectRunFailureLog(projectId: string, runId: number) {
  return request<RunFailureLogResponse>(
    `/projects/${projectId}/workspace/runs/${String(runId)}/failure-log`,
  );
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
  overrideReason?: string,
) {
  return request<PullRequestMergeResponse>(
    `${base(projectId)}/pull-requests/${pullNumber}/merge`,
    { method: 'POST', body: JSON.stringify({ method, overrideReason }) },
  );
}

export function reviewProjectPullRequest(
  projectId: string,
  pullNumber: number,
  input: PullRequestReviewInput,
) {
  return request<PullRequestReview>(
    `${base(projectId)}/pull-requests/${pullNumber}/review`,
    { method: 'POST', body: JSON.stringify(input) },
  );
}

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
