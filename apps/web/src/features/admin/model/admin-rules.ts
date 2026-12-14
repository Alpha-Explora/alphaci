import { ApiError } from '@/shared/api/request';

import type { AppRole, FeedbackStatus } from './admin-types';

export interface AdminAccessSession {
  authenticated?: boolean;
  platformRole?: string | null;
  appRole?: string | null;
}

export const ROLE_ORDER: AppRole[] = ['admin', 'lead', 'qa', 'member'];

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
