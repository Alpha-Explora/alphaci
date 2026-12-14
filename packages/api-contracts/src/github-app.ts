/**
 * The ALPHACI GitHub App and the caller's installations of it.
 *
 * GET /github/app/install-url returns GithubAppInstallUrlResponse, POST
 * /github/installations LinkGithubInstallationResponse, GET
 * /github/installations/repos LinkedGitHubReposResponse and GET
 * /github/installations/accounts GithubInstallationAccountsResponse.
 */

export interface GithubAppInstallUrlResponse {
  installUrl: string;
  appSlug: string;
}

export type GithubRepositorySelection = 'all' | 'selected';

export interface LinkGithubInstallationResponse {
  reposLinked: number;
  repositorySelection: GithubRepositorySelection;
}

/** A repository an installation gives ALPHACI access to. */
export interface LinkedGitHubRepo {
  installationId: number;
  repoFullName: string;
}

export interface LinkedGitHubReposResponse {
  repos: LinkedGitHubRepo[];
}

/** The account (organization or user) an installation belongs to. */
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
