import type { CapabilityAvailability } from '@/features/capabilities/current';

import type {
  NotificationItem,
  NotificationsStatus,
} from './notifications-types';

const QA_REFUSAL_EVENTS: ReadonlySet<string> = new Set([
  'qa.item.returned_to_dev',
  'qa.run.rejected',
  'qa.item.failed',
  'qa.item.blocked',
  'qa.item.po_rejected',
]);

const QA_SIGNED_OFF_EVENT = 'qa.run.signed_off';

export function isQaRefusal(
  item: Pick<NotificationItem, 'eventCode'>,
): boolean {
  return QA_REFUSAL_EVENTS.has(item.eventCode);
}

export function isQaLiveAlert(
  item: Pick<NotificationItem, 'eventCode'>,
): boolean {
  return isQaRefusal(item) || item.eventCode === QA_SIGNED_OFF_EVENT;
}

export function isQaSignoff(
  item: Pick<NotificationItem, 'eventCode'>,
): boolean {
  return item.eventCode === QA_SIGNED_OFF_EVENT;
}

export function isMembershipNotification(
  item: Pick<NotificationItem, 'eventCode'>,
): boolean {
  return item.eventCode === 'hierarchy.group.member_added';
}

export function notificationAlertHref(item: NotificationItem): string | null {
  if (isMembershipNotification(item)) {
    return item.groupId ? `/groups/${encodeURIComponent(item.groupId)}` : null;
  }
  if (isQaSignoff(item)) {
    return item.projectId
      ? `/projects/${encodeURIComponent(item.projectId)}#po`
      : null;
  }
  return qaRefusalHref(item);
}

export function qaRefusalHref(
  item: Pick<NotificationItem, 'projectId'>,
): string | null {
  const projectId = item.projectId ?? null;
  if (!projectId) return null;
  return `/projects/${encodeURIComponent(projectId)}?focus=my-qa-items#overview`;
}

export const MAX_QA_ALERTS = 3;

export function qaAlertsToShow(
  items: ReadonlyArray<NotificationItem>,
  seen: ReadonlySet<string>,
): NotificationItem[] {
  return items
    .filter((item) => !item.readAt && isQaLiveAlert(item) && !seen.has(item.id))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, MAX_QA_ALERTS);
}

export function toUserError(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export function feedUserId(
  userId: string | null,
  capability: CapabilityAvailability,
): string | null {
  return capability === 'enabled' ? userId : null;
}

export function gatedFeedStatus(
  capability: CapabilityAvailability,
  feedStatus: NotificationsStatus,
): NotificationsStatus {
  if (capability === 'pending') return 'loading';
  if (capability === 'disabled') return 'ready';
  return feedStatus;
}
