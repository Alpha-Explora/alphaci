import { getApiBaseUrl } from '@/shared/api/request';
import type {
  NotificationStreamSnapshot,
  NotificationsResponse,
} from '../model/notifications-types';

export function openNotificationsStream(
  userId: string,
  since: string | null,
  handlers: {
    onSnapshot: (response: NotificationsResponse, marker: string) => void;
    onOpen: () => void;
    onError: (reconnecting: boolean) => void;
  },
): { close: () => void } | null {
  if (typeof EventSource === 'undefined') return null;
  const query = since ? `?since=${encodeURIComponent(since)}` : '';
  const source = new EventSource(
    `${getApiBaseUrl()}/notifications/stream${query}`,
    { withCredentials: true },
  );
  source.onopen = handlers.onOpen;
  source.onmessage = (event: MessageEvent<string>) => {
    try {
      const value = JSON.parse(event.data) as NotificationStreamSnapshot;
      if (value.kind !== 'snapshot' || value.userId !== userId) return;
      handlers.onSnapshot(value.notifications, event.lastEventId);
    } catch {}
  };
  source.onerror = () =>
    handlers.onError(source.readyState === EventSource.CONNECTING);
  return { close: () => source.close() };
}
