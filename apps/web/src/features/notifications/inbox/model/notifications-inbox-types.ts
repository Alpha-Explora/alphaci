import type { NotificationItem } from '../../model/notifications-types';

export type NotificationsInboxFilter = 'all' | 'unread';

export interface NotificationsInboxGroup {
  label: string;
  items: NotificationItem[];
}

export type NotificationsInboxRow =
  | { type: 'header'; label: string }
  | {
      type: 'item';
      item: NotificationItem;
      repeats: NotificationItem[];
      index: number;
    };
