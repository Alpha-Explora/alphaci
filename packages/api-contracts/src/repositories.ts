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
  baseBranch: string;
  detectedProjectTypeId: string | null;
  recommendedWorkflowRecipeId: string;
  serviceName: string;
  servicePath: string;
  warnings: ExistingRepoWarning[];
}

export interface ExistingRepoSetupPullRequestResponse {
  repoFullName: string;
  branchName: string;
  workflowPath: string;
  pullRequestNumber: number;
  pullRequestUrl: string;
}

export interface ImportableRepository {
  repoFullName: string;
  name: string;
  private: boolean;
  language: string | null;
  pushedAt: string | null;
  empty: boolean;
  tracked: boolean;
}

export interface ImportableRepositoriesResponse {
  owner: string | null;
  truncated: boolean;
  items: ImportableRepository[];
}

export interface ImportRepositoriesRequest {
  repoFullNames: string[];
  workspaceId?: string;
  deliveryProjectId?: string;
  projectName?: string;
}

export type ImportRefusalCode =
  | 'REPOSITORY_ALREADY_ADDED'
  | 'REPOSITORY_NOT_ACCESSIBLE'
  | 'REPOSITORY_NOT_ADDED';

export interface ImportedRepository {
  repoFullName: string;
  projectId: string | null;
  code: ImportRefusalCode | null;
  error: string | null;
}

export interface ImportRepositoriesResponse {
  deliveryProjectId: string | null;
  items: ImportedRepository[];
}

export interface CreateGithubRepoResponse {
  repoUrl: string;
  cloneUrl: string;
  defaultBranch: string;
  branchesCreated: string[];
}

export interface CreateGithubRepoRequest {
  repoName: string;
  description?: string;
  private: boolean;
}

export interface DiscoverExistingRepoRequest {
  repoFullName: string;
  baseBranch?: string;
}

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
