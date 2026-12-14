import { getApiBaseUrl } from '@/shared/api/request';
import type {
  NotificationStreamSnapshot,
  NotificationsResponse,
} from '../model/notifications-types';

export function openNotificationsStream(
  userId: string,
  handlers: {
    onSnapshot: (response: NotificationsResponse) => void;
    onOpen: () => void;
    onError: () => void;
  },
): { close: () => void } | null {
  if (typeof EventSource === 'undefined') return null;
  const source = new EventSource(`${getApiBaseUrl()}/notifications/stream`, {
    withCredentials: true,
  });
  source.onopen = handlers.onOpen;
  source.onmessage = (event: MessageEvent<string>) => {
    try {
      const value = JSON.parse(event.data) as NotificationStreamSnapshot;
      if (value.kind !== 'snapshot' || value.userId !== userId) return;
      handlers.onSnapshot(value.notifications);
    } catch {}
  };
  source.onerror = handlers.onError;
  return { close: () => source.close() };
}
