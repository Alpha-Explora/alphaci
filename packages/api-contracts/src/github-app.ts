export interface GithubAppInstallUrlResponse {
  installUrl: string;
  appSlug: string;
}

export type GithubRepositorySelection = 'all' | 'selected';

export interface LinkGithubInstallationResponse {
  reposLinked: number;
  repositorySelection: GithubRepositorySelection;
}

export interface LinkedGitHubRepo {
  installationId: number;
  repoFullName: string;
}

export interface LinkedGitHubReposResponse {
  repos: LinkedGitHubRepo[];
}

export interface GithubInstallationAccount {
  installationId: number;
  accountLogin: string | null;
  accountId: number | null;
  accountType: 'Organization' | 'User' | null;
  repositorySelection: GithubRepositorySelection;
}

export interface GithubInstallationAccountsResponse {
  accounts: GithubInstallationAccount[];
}
