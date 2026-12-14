import type { GitHubRepo } from '@alphaci/api-contracts';

export type { GitHubRepo } from '@alphaci/api-contracts';

export interface GithubCreateRepoInput {
  repoName: string;
  description?: string;
  private: boolean;
}

export type GithubRepoDeleteErrorCode =
  | 'missing_scope'
  | 'org_restricted'
  | 'token_rejected'
  | 'forbidden'
  | 'not_found'
  | 'other';

export class GithubRepoDeleteError extends Error {
  constructor(
    public readonly code: GithubRepoDeleteErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'GithubRepoDeleteError';
  }
}

export interface GithubRepositoryDeletedEvent {
  repoFullName: string;
}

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

export type GitHubJobLogResult =
  | { status: 'ok'; content: string; truncated: boolean }
  | { status: 'expired' }
  | { status: 'no-access' };

export interface GitHubMergeResult {
  merged: boolean;
  message: string;
  sha: string | null;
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

export interface GitHubCommitAuthor {
  login: string | null;
  isMergeCommit: boolean;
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

export type GitHubBranchRelation = GitHubBranchComparison['status'];

export interface GitHubOpenPullRequestInput {
  title: string;
  head: string;
  base: string;
  body?: string;
  draft?: boolean;
}

export type GitHubOpenPullRequestResult =
  | { created: true; pullRequest: GitHubPullRequestSummary }
  | { created: false; message: string };

export interface GitHubRepoFileProbe {
  exists: boolean;
  content: string | null;
}

export type GitHubRepoFilesResult =
  | { read: true; files: Record<string, GitHubRepoFileProbe> }
  | { read: false; reason: 'unauthorized'; message: string };

export type GitHubRepoPathsResult =
  | { read: true; paths: string[]; truncated: boolean }
  | { read: false; reason: 'unauthorized'; message: string };

export type GitHubRepoPermissionsResult =
  | { read: true; push: boolean; admin: boolean }
  | { read: false; reason: 'unauthorized' | 'unreadable' };

export type GitHubTokenPermissions = Readonly<Record<string, 'read' | 'write'>>;

export interface GitHubCommitFilesInput {
  fromBranch: string;
  fromSha?: string;
  replaceExisting?: boolean;
  newBranch: string;
  message: string;
  files: { path: string; content: string }[];
}

export type GitHubCommitFilesResult =
  | { committed: true; commitSha: string }
  | {
      committed: false;
      reason:
        | 'unauthorized'
        | 'forbidden'
        | 'branch_exists'
        | 'base_missing'
        | 'base_moved';
      message: string;
    };

export interface GithubRepositoriesPort {
  getEnforcedOrg(): string;
  onRepositoryDeleted(
    listener: (event: GithubRepositoryDeletedEvent) => void,
  ): void;
  createRepo(
    accessToken: string,
    input: GithubCreateRepoInput,
    ownerLogin?: string,
  ): Promise<{
    repoUrl: string;
    cloneUrl: string;
    ownerLogin: string;
    repoName: string;
  }>;
  deleteRepo(
    accessToken: string,
    owner: string,
    repo: string,
  ): Promise<boolean>;
  deleteRepoForUser(
    accessToken: string,
    owner: string,
    repo: string,
  ): Promise<void>;
  repoExists(accessToken: string, repoFullName: string): Promise<boolean>;
  getRepo(
    accessToken: string,
    owner: string,
    repo: string,
  ): Promise<GitHubRepo>;
  getRepoPermissions(
    accessToken: string,
    repoFullName: string,
  ): Promise<GitHubRepoPermissionsResult>;
  isOrganizationAccount(accessToken: string, login: string): Promise<boolean>;
}

export interface GithubAccessPort {
  getInstallationAccessTokenForUser(userId: string): Promise<string | null>;
  getInstallationAccessTokenForUserRepo(
    userId: string,
    repoFullName: string,
  ): Promise<string | null>;
  getOrganizationProvisioningContext(
    userId: string,
    installationId: number,
  ): Promise<{ accessToken: string; ownerLogin: string }>;
  getOrganizationProvisioningContextByLogin(
    orgLogin: string,
  ): Promise<{ accessToken: string; ownerLogin: string }>;
  getRepoInstallationAccessToken(
    repoFullName: string,
    permissions: GitHubTokenPermissions,
  ): Promise<string | null>;
}

export interface GithubBranchesPort {
  branchExists(
    accessToken: string,
    owner: string,
    repo: string,
    branch: string,
  ): Promise<boolean>;
  createBranch(
    accessToken: string,
    owner: string,
    repo: string,
    branchName: string,
    fromBranch: string,
  ): Promise<void>;
  fastForwardBranch(
    accessToken: string,
    owner: string,
    repo: string,
    branch: string,
    sha: string,
  ): Promise<boolean>;
  getBranchHeadSha(
    accessToken: string,
    repoFullName: string,
    branch: string,
  ): Promise<string | null>;
  listBranches(
    accessToken: string,
    repoFullName: string,
  ): Promise<GitHubBranchSummary[]>;
  listBranchHeadAuthors(
    accessToken: string,
    repoFullName: string,
  ): Promise<Map<string, string | null>>;
  compareBranches(
    accessToken: string,
    repoFullName: string,
    base: string,
    head: string,
  ): Promise<GitHubBranchComparison | null>;
  getBranchRelation(
    accessToken: string,
    repoFullName: string,
    base: string,
    head: string,
  ): Promise<GitHubBranchRelation | null>;
  getCommitAuthor(
    accessToken: string,
    repoFullName: string,
    sha: string,
  ): Promise<GitHubCommitAuthor | null>;
  getFileContent(
    accessToken: string,
    owner: string,
    repo: string,
    filePath: string,
    ref: string,
  ): Promise<string | null>;
  putFileContent(
    accessToken: string,
    owner: string,
    repo: string,
    filePath: string,
    content: string,
    branch: string,
    message: string,
  ): Promise<{ commitSha: string; commitUrl: string | null }>;
  listRepoContents(
    accessToken: string,
    repoFullName: string,
    path: string,
    ref: string,
  ): Promise<GitHubContentListing>;
  listPathCommits(
    accessToken: string,
    repoFullName: string,
    ref: string,
    dirPath: string,
    entryPaths: readonly string[],
  ): Promise<GitHubPathCommits>;
  readRepoFiles(
    accessToken: string,
    repoFullName: string,
    ref: string,
    paths: readonly string[],
  ): Promise<GitHubRepoFilesResult>;
  listRepoPaths(
    accessToken: string,
    repoFullName: string,
    ref: string,
  ): Promise<GitHubRepoPathsResult>;
  commitFilesToNewBranch(
    accessToken: string,
    repoFullName: string,
    input: GitHubCommitFilesInput,
  ): Promise<GitHubCommitFilesResult>;
}

export interface GithubPullRequestsPort {
  createPullRequest(
    accessToken: string,
    owner: string,
    repo: string,
    pullRequest: { title: string; head: string; base: string; body?: string },
  ): Promise<{ number: number; htmlUrl: string }>;
  openPullRequest(
    accessToken: string,
    repoFullName: string,
    input: GitHubOpenPullRequestInput,
  ): Promise<GitHubOpenPullRequestResult>;
  findOpenPullRequest(
    accessToken: string,
    repoFullName: string,
    head: string,
    base: string,
  ): Promise<GitHubPullRequestSummary | null>;
  listPullRequests(
    accessToken: string,
    repoFullName: string,
    state?: 'open' | 'closed' | 'all',
    limit?: number,
  ): Promise<GitHubPullRequestSummary[]>;
  getPullRequest(
    accessToken: string,
    repoFullName: string,
    pullNumber: number,
  ): Promise<GitHubPullRequestDetail | null>;
  getPullRequestFiles(
    accessToken: string,
    repoFullName: string,
    pullNumber: number,
    limit?: number,
  ): Promise<GitHubPullRequestFile[]>;
  getPullRequestChecks(
    accessToken: string,
    repoFullName: string,
    headSha: string,
  ): Promise<GitHubPullRequestCheck[]>;
  mergePullRequest(
    accessToken: string,
    repoFullName: string,
    pullNumber: number,
    options?: { method?: 'merge' | 'squash' | 'rebase'; sha?: string },
  ): Promise<GitHubMergeResult>;
}

export interface GithubActionsPort {
  ensureDeploymentEnvironment(input: {
    userId: string;
    repoFullName: string;
    environmentName: string;
    sourceBranch: string;
  }): Promise<void>;
  setActionsSecret(
    accessToken: string | null | undefined,
    owner: string,
    repo: string,
    secretName: string,
    secretValue: string,
    options?: { throwOnFailure?: boolean },
  ): Promise<void>;
  setActionsSecretStrict(
    accessToken: string,
    owner: string,
    repo: string,
    secretName: string,
    secretValue: string,
  ): Promise<void>;
  setActionsVariableStrict(
    accessToken: string,
    owner: string,
    repo: string,
    variableName: string,
    variableValue: string,
  ): Promise<void>;
  deleteActionsSecret(
    accessToken: string,
    owner: string,
    repo: string,
    secretName: string,
  ): Promise<void>;
  listActionsSecretNames(
    accessToken: string,
    owner: string,
    repo: string,
  ): Promise<Set<string>>;
  listWorkflowRuns(
    accessToken: string,
    repoFullName: string,
    branch?: string | null,
    limit?: number,
  ): Promise<GitHubWorkflowRunSummary[]>;
  getLatestWorkflowFileRun(
    accessToken: string,
    repoFullName: string,
    workflowFile: string,
    branch: string,
  ): Promise<GitHubWorkflowRunSummary | null>;
  getWorkflowRunJobs(
    accessToken: string,
    repoFullName: string,
    runId: number,
  ): Promise<GitHubRunJob[]>;
  getJobLogs(
    accessToken: string,
    repoFullName: string,
    jobId: number,
    maxChars?: number,
  ): Promise<GitHubJobLogResult>;
  dispatchWorkflow(
    accessToken: string,
    repoFullName: string,
    workflowFile: string,
    ref: string,
    inputs?: Record<string, string>,
  ): Promise<GitHubDispatchWorkflowResult>;
}

export interface GithubGovernancePort {
  requiresPullRequestToPush(
    accessToken: string,
    owner: string,
    repo: string,
    branch: string,
  ): Promise<boolean | null>;
  getBranchProtectionSummary(
    accessToken: string,
    owner: string,
    repo: string,
    branch: string,
  ): Promise<GithubBranchProtectionSummary | null>;
  ensurePullRequestProtection(
    accessToken: string,
    owner: string,
    repo: string,
    branch: string,
    options?: GithubPullRequestProtectionOptions,
  ): Promise<GithubBranchProtectionOutcome>;
  ensurePipelineOwnersTeam(
    accessToken: string,
    org: string,
    repo: string,
    memberLogins: readonly string[],
  ): Promise<GithubPipelineOwnersTeamOutcome>;
  ensurePipelineOwnersRuleset(
    accessToken: string,
    owner: string,
    repo: string,
    options: { branches: readonly string[]; bypassAppId: number | null },
  ): Promise<GithubRulesetOutcome>;
}

export interface GithubActivityPort {
  listCommits(
    accessToken: string,
    repoFullName: string,
    query: GitHubCommitListQuery,
  ): Promise<GitHubCommitPage>;
  listRepositoryEvents(
    accessToken: string,
    repoFullName: string,
    options?: { etag?: string | null },
  ): Promise<GitHubRepositoryEventsResult>;
  compareCommits(
    accessToken: string,
    repoFullName: string,
    base: string,
    head: string,
    limit?: number,
  ): Promise<GitHubPushCommits | null>;
  getPullRequestHeadline(
    accessToken: string,
    repoFullName: string,
    pullNumber: number,
  ): Promise<GitHubPullRequestHeadline | null>;
}

export interface GithubProjectPort
  extends
    GithubRepositoriesPort,
    GithubAccessPort,
    GithubBranchesPort,
    GithubPullRequestsPort,
    GithubActionsPort,
    GithubGovernancePort,
    GithubActivityPort {}

export type GitHubDispatchWorkflowResult =
  | { dispatched: true }
  | {
      dispatched: false;
      reason: 'unauthorized' | 'forbidden' | 'not_found';
      message: string;
    };

export interface GithubTeamMembershipChangedEvent {
  action: string;
  login: string;
  teamSlug: string;
  installationId: number;
}

export interface GithubOrganizationMember {
  login: string;
  avatarUrl: string | null;
}

export interface GithubOrganizationPort {
  getEnforcedOrg(): string;
  onTeamMembershipChanged(
    listener: (event: GithubTeamMembershipChangedEvent) => void,
  ): void;
  readOrganizationMembers(input: {
    org: string;
    userId: string;
    userToken: string | null;
  }): Promise<GithubOrganizationMember[] | null>;
  getTeamMembership(
    teamSlug: string,
    login: string,
    token: string,
  ): Promise<boolean | null>;
  listTeamMembers(userId: string, teamSlug: string): Promise<string[]>;
  listTeamMembersWithToken(teamSlug: string, token: string): Promise<string[]>;
  readTeamRoster(teamSlug: string, token: string): Promise<string[] | null>;
  createInstallationAccessToken(installationId: number): Promise<string>;
  getInstallationAccessTokenForUser(userId: string): Promise<string | null>;
  getInstallationAccessTokenForUserRepo(
    userId: string,
    repoFullName: string,
  ): Promise<string | null>;
  getOrganizationProvisioningContextByLogin(
    orgLogin: string,
  ): Promise<{ accessToken: string; ownerLogin: string }>;
}

export interface GithubBranchProtectionSummary {
  protected: boolean;
  pullRequestRequired: boolean;
  allowForcePushes: boolean;
  allowDeletions: boolean;
}

export interface GithubPullRequestProtectionOptions {
  seedStatusChecks?: readonly string[];
}

export type GithubBranchProtectionStatus =
  'applied' | 'unchanged' | 'missing' | 'failed';

export interface GithubBranchProtectionOutcome {
  status: GithubBranchProtectionStatus;
  error?: string;
}

export const PIPELINE_OWNERS_TEAM_SLUG = 'alphaci-pipeline-owners';
export const PIPELINE_OWNERS_RULESET_NAME = 'ALPHACI pipeline owners';

export type GithubPipelineOwnersTeamOutcome =
  | {
      status: 'applied';
      teamSlug: string;
      members: string[];
      notOrgMembers: string[];
    }
  | { status: 'unavailable'; error: string }
  | { status: 'failed'; error: string };

export type GithubRulesetStatus =
  'applied' | 'unchanged' | 'unavailable' | 'failed';

export interface GithubRulesetOutcome {
  status: GithubRulesetStatus;
  error?: string;
}

export interface GitHubCommitListQuery {
  branch: string;
  perPage: number;
  page: number;
}

export interface GitHubCommitSummary {
  sha: string;
  message: string;
  authorLogin: string | null;
  authorName: string;
  authoredAt: string;
  url: string;
}

export interface GitHubCommitPage {
  items: GitHubCommitSummary[];
  hasNextPage: boolean;
}

export interface GitHubRepositoryEvent {
  id: string;
  type: string;
  actor: { login: string } | null;
  createdAt: string;
  payload: Record<string, unknown>;
}

export type GitHubRepositoryEventsResult =
  | { status: 'not_modified' }
  | {
      status: 'modified';
      events: GitHubRepositoryEvent[];
      etag: string | null;
    };

export interface GitHubPushCommits {
  status: string;
  totalCommits: number;
  commits: Array<{ sha: string; message: string; authorName: string }>;
}

export interface GitHubPullRequestHeadline {
  title: string;
  merged: boolean;
  mergedByLogin: string | null;
  htmlUrl: string;
}

export const GITHUB_PROJECT_PORT = Symbol('GithubProjectPort');
export const GITHUB_ORGANIZATION_PORT = Symbol('GithubOrganizationPort');
