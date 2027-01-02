export type GithubOrganizationAccess =
  | 'ready'
  | 'selected_repositories'
  | 'suspended'
  | 'not_installed'
  | 'unchecked';

export interface GithubOrganization {
  id: string;
  login: string;
  isMain: boolean;
  access: GithubOrganizationAccess;
  checkedAt: string | null;
  addedAt: string;
}

export interface GithubOrganizationsResponse {
  items: GithubOrganization[];
  installUrl: string | null;
}
