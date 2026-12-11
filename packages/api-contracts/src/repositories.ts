/**
 * GitHub repositories: the caller's repositories (GET /github/repos returns
 * GitHubReposResponse), and onboarding one that already exists (POST
 * /existing-repos/discover returns ExistingRepoDiscoveryResponse,
 * POST .../setup-pr ExistingRepoSetupPullRequestResponse).
 */

export interface GitHubRepo {
  id: number;
  name: string;
  fullName: string;
  private: boolean;
  description: string | null;
  defaultBranch: string;
  htmlUrl: string;
  updatedAt: string;
}

/** Empty when the session holds no GitHub token. */
export interface GitHubReposResponse {
  repos: GitHubRepo[];
}

export type ExistingRepoWarningCode =
  | 'branch_protected'
  | 'sonar_already_configured'
  | 'uat_missing'
  | 'project_type_undetected';

export interface ExistingRepoWarning {
  code: ExistingRepoWarningCode;
  message: string;
}

export interface ExistingRepoDiscoveryResponse {
  repoFullName: string;
  /** The repository's own default branch, read from GitHub. */
  baseBranch: string;
  detectedProjectTypeId: string | null;
  recommendedWorkflowRecipeId: string;
  serviceName: string;
  servicePath: string;
  /**
   * What setup will do, and what it cannot do, said before anything is
   * written: a protected branch that will reject the push, a SonarCloud
   * config that will be left alone.
   */
  warnings: ExistingRepoWarning[];
}

export interface ExistingRepoSetupPullRequestResponse {
  repoFullName: string;
  branchName: string;
  workflowPath: string;
  pullRequestNumber: number;
  pullRequestUrl: string;
}

/**
 * POST /github/repos: a new repository and the branches created on it. A
 * missing GitHub sign-in is a 400 with code GITHUB_TOKEN_MISSING.
 */
export interface CreateGithubRepoResponse {
  repoUrl: string;
  cloneUrl: string;
  defaultBranch: string;
  branchesCreated: string[];
}

/** Body of POST /github/repos. */
export interface CreateGithubRepoRequest {
  /** 1 to 100 characters. */
  repoName: string;
  description?: string;
  private: boolean;
}

/** Body of POST /existing-repos/discover. `repoFullName` is `owner/name`. */
export interface DiscoverExistingRepoRequest {
  repoFullName: string;
  baseBranch?: string;
}

/** Body of POST /existing-repos/setup-pr. */
export interface SetupExistingRepoPrRequest {
  repoFullName: string;
  baseBranch?: string;
  projectTypeId: string;
  workflowRecipeId?: string;
  serviceName: string;
  servicePath?: string;
  outputFileName?: string;
  nodeVersion?: string;
  coverageThreshold?: number;
}
