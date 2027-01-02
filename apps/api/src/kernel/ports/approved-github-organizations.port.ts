export const APPROVED_GITHUB_ORGANIZATIONS = Symbol(
  'APPROVED_GITHUB_ORGANIZATIONS',
);

export interface ApprovedGithubOrganizationsPort {
  findApprovedId(login: string): Promise<string | null>;
}
