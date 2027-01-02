import { ApiError } from '@/shared/api/request';

import type { AppRole, FeedbackRecord, FeedbackStatus } from './admin-types';

export interface AdminAccessSession {
  authenticated?: boolean;
  platformRole?: string | null;
  appRole?: string | null;
}

export const ROLE_ORDER: AppRole[] = ['admin', 'lead', 'qa', 'member'];

export const ROLE_ABOUT: Record<AppRole, string> = {
  admin: 'Full access, including these Admin pages.',
  lead: 'Creates Projects, writes requirements and manages team members.',
  qa: 'Writes test cases, tests the uat build and signs it off.',
  member: 'Creates repositories and works in the Projects they belong to.',
};

export interface AdminTab {
  href: string;
  label: string;
  isActive: (pathname: string) => boolean;
}

export function adminTabs({
  organizations,
  instances,
}: Readonly<{ organizations: boolean; instances: boolean }>): AdminTab[] {
  const page = (href: string, label: string): AdminTab => ({
    href,
    label,
    isActive: (pathname) => pathname === href,
  });
  return [
    {
      ...page('/admin', 'Users'),
      isActive: (pathname) =>
        pathname === '/admin' || pathname.startsWith('/admin/users/'),
    },
    ...(organizations ? [page('/admin/organizations', 'Organizations')] : []),
    page('/admin/feedback', 'Feedback'),
    page('/admin/system', 'System'),
    ...(instances ? [page('/admin/instances', 'Instances')] : []),
  ];
}

export function canAccessAdmin(
  session: AdminAccessSession | null | undefined,
): boolean {
  if (!session?.authenticated) return false;
  return session.platformRole === 'super_admin' || session.appRole === 'admin';
}

export function isSuperAdmin(
  session: AdminAccessSession | null | undefined,
): boolean {
  return session?.platformRole === 'super_admin';
}

export const NEXT_FEEDBACK_STATUS: Record<FeedbackStatus, FeedbackStatus> = {
  open: 'in_review',
  in_review: 'resolved',
  resolved: 'dismissed',
  dismissed: 'open',
};

export const FEEDBACK_STATUS_FILTERS: Array<{
  value: FeedbackStatus | 'all';
  label: string;
}> = [
  { value: 'all', label: 'All' },
  { value: 'open', label: 'Open' },
  { value: 'in_review', label: 'In review' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'dismissed', label: 'Dismissed' },
];

export const FEEDBACK_STATUS_TEXT: Record<
  FeedbackStatus,
  { label: string; tone: 'amber' | 'info' | 'success' | 'muted'; next: string }
> = {
  open: { label: 'Open', tone: 'amber', next: 'Start review' },
  in_review: { label: 'In review', tone: 'info', next: 'Mark resolved' },
  resolved: { label: 'Resolved', tone: 'success', next: 'Dismiss' },
  dismissed: { label: 'Dismissed', tone: 'muted', next: 'Reopen' },
};

export const FEEDBACK_CATEGORY_LABELS: Record<
  FeedbackRecord['category'],
  string
> = {
  general: 'General',
  bug: 'Bug',
  feature_request: 'Feature request',
  billing: 'Billing',
  other: 'Other',
};

export function describeRoleError(cause: unknown): string {
  if (cause instanceof ApiError) {
    if (cause.status === 403) return 'you need platform-admin access.';
    const detail = cause.details as { message?: string | string[] } | undefined;
    const message = Array.isArray(detail?.message)
      ? detail?.message.join(', ')
      : detail?.message;
    return message ?? `request failed (${String(cause.status)}).`;
  }
  return 'unexpected error. Please try again.';
}
