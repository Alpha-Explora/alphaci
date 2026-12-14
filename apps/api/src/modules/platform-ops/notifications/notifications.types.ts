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

export interface CreateNotificationInput {
  userId: string;
  projectId?: string | null;
  workspaceId?: string | null;
  sourceEventId?: string | null;
  eventCode: string;
  title: string;
  body: string;
}
