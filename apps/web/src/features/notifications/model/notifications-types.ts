export type {
  NotificationItem,
  NotificationPreferences,
  NotificationsListResponse,
  NotificationsResponse,
  NotificationStreamSnapshot,
} from '@/shared/api/contracts';

export interface UpdateNotificationPreferencesRequest {
  inAppEnabled?: boolean;
  emailEnabled?: boolean;
}

export type NotificationsStatus = 'idle' | 'loading' | 'ready' | 'error';
