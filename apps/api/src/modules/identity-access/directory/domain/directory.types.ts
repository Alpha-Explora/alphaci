export type MemberDirectorySourceKind = 'github_org' | 'accounts';

export interface DirectoryCaller {
  userId: string;
  githubToken: string | null;
}

export interface DirectoryPerson {
  login: string;
  avatarUrl: string | null;
}

export type DirectoryRead =
  | { kind: 'ok'; people: DirectoryPerson[] }
  | { kind: 'unavailable'; reason: string };

export interface DirectoryEntry {
  id: string | null;
  login: string;
  name: string | null;
  email: string | null;
  avatarUrl: string | null;
  hasAccount: boolean;
}

export interface DirectoryDescription {
  source: MemberDirectorySourceKind;
  organization: string | null;
}

export interface DirectoryListing extends DirectoryDescription {
  members: DirectoryEntry[];
}

export interface DirectoryQuery {
  search?: string;
  limit?: number;
}
