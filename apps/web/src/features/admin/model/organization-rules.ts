import type { GithubOrganizationAccess } from './admin-types';

export interface OrganizationAccessText {
  label: string;
  tone: 'success' | 'amber' | 'danger' | 'muted';
  fix: string | null;
}

export const ORGANIZATION_ACCESS: Record<
  GithubOrganizationAccess,
  OrganizationAccessText
> = {
  ready: { label: 'Connected', tone: 'success', fix: null },
  selected_repositories: {
    label: 'Limited access',
    tone: 'amber',
    fix: 'The GitHub App opens only some repositories. Give it access to all repositories on GitHub, then check again.',
  },
  suspended: {
    label: 'Suspended',
    tone: 'danger',
    fix: 'The GitHub App is suspended on this organization. An owner can turn it back on in GitHub.',
  },
  not_installed: {
    label: 'No access',
    tone: 'danger',
    fix: 'The GitHub App is not installed on this organization. Install it, then check again.',
  },
  unchecked: {
    label: 'Not checked',
    tone: 'muted',
    fix: 'GitHub has not confirmed the access yet. Check again.',
  },
};

const ORGANIZATION_NAME = /^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i;

export function organizationName(input: string): string | null {
  const name = input
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/^(?:www\.)?github\.com\/(?:orgs\/)?/i, '')
    .split('/')[0]!;
  return ORGANIZATION_NAME.test(name) ? name : null;
}
