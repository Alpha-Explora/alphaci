export type PlatformAppRole = 'admin' | 'lead' | 'qa' | 'member';
export type PlatformAppRoleSource = 'github_team' | 'manual';

export interface PlatformAdminPort {
  findAppRoleWithSource(
    userId: string,
  ): Promise<{ role: PlatformAppRole; source: PlatformAppRoleSource }>;
  setAppRole(
    userId: string,
    role: PlatformAppRole,
    source?: PlatformAppRoleSource,
  ): Promise<void>;
  listGithubTeamSyncedUsers(): Promise<
    Array<{ id: string; login: string; appRole: PlatformAppRole }>
  >;
  findUserIdByGithubLogin(login: string): Promise<string | null>;
}

export const PLATFORM_ADMIN_PORT = Symbol('PLATFORM_ADMIN_PORT');
