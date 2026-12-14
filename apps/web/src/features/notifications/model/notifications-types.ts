export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  eventCode: string;
  readAt: string | null;
  createdAt: string;
  projectId: string | null;
  groupId: string | null;
  deliveryProjectId: string | null;
}

export interface NotificationsResponse {
  userId?: string;
  enabled: boolean;
  items: NotificationItem[];
  unreadCount: number;
}

export interface NotificationPreferences {
  userId: string;
  inAppEnabled: boolean;
  emailEnabled: boolean;
  updatedAt: string;
}

export interface UpdateNotificationPreferencesRequest {
  inAppEnabled?: boolean;
  emailEnabled?: boolean;
}

export type NotificationsStatus = 'idle' | 'loading' | 'ready' | 'error';
