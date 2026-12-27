export interface GitHubBranchSummary {
  name: string;
  protected: boolean;
  commitSha: string;
}

export type GitHubContentEntryType = 'file' | 'dir' | 'symlink' | 'submodule';

export interface GitHubContentEntry {
  name: string;
  path: string;
  type: GitHubContentEntryType;
  size: number;
  sha: string;
}

export interface GitHubContentListing {
  path: string;
  ref: string;
  entries: GitHubContentEntry[];
  file: GitHubFileContent | null;
}

export interface GitHubFileContent {
  name: string;
  path: string;
  size: number;
  sha: string;
  content: string | null;
  truncated: boolean;
  htmlUrl: string | null;
}

export interface GitHubPathCommit {
  sha: string;
  shortSha: string;
  message: string;
  committedAt: string;
  authorLogin: string | null;
  authorName: string | null;
  authorAvatarUrl: string | null;
}

export interface GitHubPathCommits {
  latest: GitHubPathCommit | null;
  totalCommits: number | null;
  entries: Record<string, GitHubPathCommit | null>;
}

export interface GitHubWorkflowRunSummary {
  id: number;
  name: string;
  displayTitle: string;
  headBranch: string;
  headSha: string;
  workflowPath: string | null;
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

export interface GitHubRunStep {
  name: string;
  status: string;
  conclusion: string | null;
  number: number;
  startedAt: string | null;
  completedAt: string | null;
}

export interface GitHubRunJob {
  id: number;
  name: string;
  status: string;
  conclusion: string | null;
  startedAt: string | null;
  completedAt: string | null;
  htmlUrl: string | null;
  steps: GitHubRunStep[];
}

export interface GitHubPullRequestSummary {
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

export interface GitHubPullRequestDetail extends GitHubPullRequestSummary {
  mergeable: boolean | null;
  mergeableState: string;
  headSha: string;
  body: string | null;
}

export type GitHubReviewState =
  'approved' | 'changes_requested' | 'commented' | 'dismissed' | 'pending';

export interface GitHubPullRequestReview {
  author: string | null;
  state: GitHubReviewState;
  commitSha: string | null;
  body: string | null;
  submittedAt: string | null;
}

export interface GitHubCheckAnnotation {
  path: string;
  line: number | null;
  level: string;
  title: string | null;
  message: string;
}

export interface GitHubPullRequestCheck {
  name: string;
  status: string;
  conclusion: string | null;
  detailsUrl: string | null;
  startedAt: string | null;
  completedAt: string | null;
  id: number | null;
  kind: 'check-run' | 'status';
  workflowName: string | null;
  event: string | null;
  jobId: number | null;
  title: string | null;
  summary: string | null;
  description: string | null;
  annotations?: GitHubCheckAnnotation[];
}

export interface GitHubPullRequestFile {
  filename: string;
  status: string;
  additions: number;
  deletions: number;
  changes: number;
  patch: string | null;
}

export interface GitHubComparisonCommit {
  sha: string;
  headline: string;
  author: string | null;
  authoredAt: string | null;
}

export interface GitHubBranchComparison {
  status: 'ahead' | 'behind' | 'diverged' | 'identical';
  aheadBy: number;
  behindBy: number;
  totalCommits: number;
  commits: GitHubComparisonCommit[];
  files: GitHubPullRequestFile[];
  filesTruncated: boolean;
}

export type ProjectLogUnavailableReason = 'log-expired' | 'log-no-access';

export interface ProjectFileCommitsResponse extends GitHubPathCommits {
  path: string;
  ref: string;
}

export interface ProjectBranchesResponse {
  defaultBranch: string;
  branches: GitHubBranchSummary[];
  canCreateBranch: boolean;
}

export interface ProjectWorkflowRunsResponse {
  repoFullName: string;
  actionsUrl: string;
  runs: GitHubWorkflowRunSummary[];
}

export interface ProjectPullRequestsResponse {
  repoFullName: string;
  pullsUrl: string;
  pullRequests: GitHubPullRequestSummary[];
}

export interface ProjectJobLogResponse {
  available: boolean;
  content: string;
  truncated: boolean;
  reason?: ProjectLogUnavailableReason;
}

export interface ProjectRunFailureLogResponse {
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
  failures: ProjectRunFailureEntry[];
  omittedFailures?: number;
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

export interface ProjectPullRequestDetailResponse {
  repoFullName: string;
  pullRequest: GitHubPullRequestDetail;
  checks: GitHubPullRequestCheck[];
  checksUnavailable: boolean;
  viewerIsAuthor: boolean;
  conflicts: ProjectPullRequestConflicts | null;
  review: ProjectPullRequestReview | null;
}

export type ProjectPullRequestReviewState =
  'waiting' | 'approved' | 'changes_requested' | 'outdated';

export interface ProjectPullRequestReview {
  devLead: { login: string | null; name: string | null };
  state: ProjectPullRequestReviewState;
  note: string | null;
  viewerIsDevLead: boolean;
  canReview: boolean;
  canMerge: boolean;
  canOverride: boolean;
}

export interface ProjectPullRequestReviewInput {
  decision: 'approve' | 'request_changes';
  headSha: string;
  note?: string;
}

export interface WaitingPullRequest {
  projectId: string;
  projectName: string;
  repository: string;
  number: number;
  title: string;
  headRef: string;
  baseRef: string;
  author: string | null;
  updatedAt: string;
  state: ProjectPullRequestReviewState;
}

export interface WaitingPullRequestsResponse {
  items: WaitingPullRequest[];
  incomplete: boolean;
}

export interface ProjectPullRequestConflicts {
  files: Array<{ path: string; headChanges: number; baseChanges: number }>;
  truncated: boolean;
}

export interface ProjectPullRequestMergeResponse {
  merged: boolean;
  message: string;
  sha: string | null;
}

export interface ProjectBranchComparisonResponse {
  repoFullName: string;
  base: string;
  head: string;
  comparison: GitHubBranchComparison;
  existingPullRequest: GitHubPullRequestSummary | null;
}

export interface ProjectPullRequestCreateInput {
  base: string;
  head: string;
  title: string;
  body?: string;
  draft?: boolean;
}

export type ProjectPullRequestCreateResponse =
  | { created: true; pullRequest: GitHubPullRequestSummary }
  | { created: false; message: string };
