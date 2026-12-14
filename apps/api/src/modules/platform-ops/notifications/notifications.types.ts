export type {
  NotificationItem,
  NotificationPreferences,
  NotificationsResponse,
} from '@alphaci/api-contracts';

export interface CreateNotificationInput {
  userId: string;
  projectId?: string | null;
  workspaceId?: string | null;
  sourceEventId?: string | null;
  eventCode: string;
  title: string;
  body: string;
}
