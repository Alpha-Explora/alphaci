import type { PlatformAppRole } from './platform-admin.port';

export interface GithubTeamRolePort {
  resolveSeedRole(
    login: string,
    token: string,
    isOrgOwner: boolean,
  ): Promise<PlatformAppRole | null>;
  syncRoleForUser(input: {
    userId: string;
    login: string;
    token: string;
    isOrgOwner?: boolean;
    trigger: string;
  }): Promise<unknown>;
}

export const GITHUB_TEAM_ROLE_PORT = Symbol('GithubTeamRolePort');
