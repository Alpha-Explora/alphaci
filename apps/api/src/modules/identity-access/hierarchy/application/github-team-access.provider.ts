export interface EnsureTeamResult {
  githubTeamId: string;
  githubTeamSlug: string;
}

export interface VerifyPermissionResult {
  hasAccess: boolean;
  permission?: string;
  hasUnapprovedGrant?: boolean;
}

export abstract class GithubTeamAccessProvider {
  abstract ensureTeam(input: {
    repositoryId: string;
    repoFullName: string;
    actingUserId: string;
  }): Promise<EnsureTeamResult>;

  abstract addMember(input: {
    orgLogin: string;
    githubTeamSlug: string;
    githubLogin: string;
    repoFullName: string;
    actingUserId: string;
  }): Promise<void>;

  abstract removeMember(input: {
    orgLogin: string;
    githubTeamSlug: string;
    githubLogin: string;
    repoFullName: string;
    actingUserId: string;
  }): Promise<void>;

  abstract verifyEffectivePermission(input: {
    repoFullName: string;
    githubLogin: string;
    expectedPermission: 'write';
    expectedTeamSlug?: string;
    intent?: 'grant' | 'revoke';
    isRepositoryCreator?: boolean;
    actingUserId: string;
  }): Promise<VerifyPermissionResult>;
}
