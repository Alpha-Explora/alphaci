import { request } from '@/shared/api/request';

import type {
  NotificationPreferences,
  NotificationsListResponse,
  UpdateNotificationPreferencesRequest,
} from '../model/notifications-types';

export const notificationsRepository = {
  async list(): Promise<NotificationsListResponse> {
    return request<NotificationsListResponse>('/notifications');
  },

  async markRead(id: string): Promise<{ id: string; read: true }> {
    return request<{ id: string; read: true }>(
      `/notifications/${encodeURIComponent(id)}/read`,
      { method: 'POST' },
    );
  },

  async getPreferences(): Promise<NotificationPreferences> {
    return request<NotificationPreferences>('/notifications/preferences');
  },

  async updatePreferences(
    payload: UpdateNotificationPreferencesRequest,
  ): Promise<NotificationPreferences> {
    return request<NotificationPreferences>('/notifications/preferences', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
};
