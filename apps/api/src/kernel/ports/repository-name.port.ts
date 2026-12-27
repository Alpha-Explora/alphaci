import type { SqlExecutor } from '#kernel/db/database.service';

export interface RepositoryNameChange {
  from: string;
  to: string;
}

export interface RepositoryNameHolder {
  renameRepository(
    change: RepositoryNameChange,
    db: SqlExecutor,
  ): Promise<void>;
}

export const CI_REPOSITORY_NAMES = Symbol('CiRepositoryNames');
export const GITHUB_APP_REPOSITORY_NAMES = Symbol('GithubAppRepositoryNames');
export const AUDIT_REPOSITORY_NAMES = Symbol('AuditRepositoryNames');
export const DEPLOYMENT_REPOSITORY_NAMES = Symbol('DeploymentRepositoryNames');

export function isCaseOnlyRename({ from, to }: RepositoryNameChange): boolean {
  return from.toLowerCase() === to.toLowerCase();
}
