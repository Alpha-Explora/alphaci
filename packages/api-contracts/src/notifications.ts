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

export interface NotificationsListResponse extends NotificationsResponse {
  userId: string;
}

export interface NotificationPreferences {
  userId: string;
  inAppEnabled: boolean;
  emailEnabled: boolean;
  updatedAt: string;
}

export interface NotificationStreamSnapshot {
  kind: 'snapshot';
  userId: string;
  notifications: NotificationsResponse;
}

export interface NotificationSwitch {
  available: boolean;
  enabled: boolean;
  changedAt: string | null;
  changedBy: string | null;
}
