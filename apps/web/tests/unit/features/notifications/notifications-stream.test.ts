import { openNotificationsStream } from '../../../../src/features/notifications/data/notifications-stream';

class FakeSource {
  static readonly CONNECTING = 0;
  static last: FakeSource;
  readyState = 1;
  onopen?: () => void;
  onmessage?: (event: { data: string; lastEventId: string }) => void;
  onerror?: () => void;
  close = jest.fn();
  constructor(readonly url: string) {
    FakeSource.last = this;
  }
}

const handlers = {
  onSnapshot: jest.fn(),
  onOpen: jest.fn(),
  onError: jest.fn(),
};
const original = globalThis.EventSource;
beforeEach(() => {
  jest.clearAllMocks();
  globalThis.EventSource = FakeSource as unknown as typeof EventSource;
});
afterAll(() => {
  globalThis.EventSource = original;
});

it('tells the server which list it holds', () => {
  openNotificationsStream('member', null, handlers);
  expect(FakeSource.last.url).toMatch(/\/notifications\/stream$/);
  openNotificationsStream('member', '3|1|2026-12-29 17:00:00+00', handlers);
  expect(
    new URL(FakeSource.last.url, 'http://x').searchParams.get('since'),
  ).toBe('3|1|2026-12-29 17:00:00+00');
});

it('passes on the list with its marker, for this account only', () => {
  openNotificationsStream('member', null, handlers);
  const notifications = { enabled: true, items: [], unreadCount: 0 };
  const event = (userId: string) => ({
    data: JSON.stringify({ kind: 'snapshot', userId, notifications }),
    lastEventId: '3|1|noon',
  });
  FakeSource.last.onmessage?.(event('someone-else'));
  expect(handlers.onSnapshot).not.toHaveBeenCalled();
  FakeSource.last.onmessage?.(event('member'));
  expect(handlers.onSnapshot).toHaveBeenCalledWith(notifications, '3|1|noon');
});

it('tells a reconnect from a refusal', () => {
  openNotificationsStream('member', null, handlers);
  FakeSource.last.readyState = 0;
  FakeSource.last.onerror?.();
  FakeSource.last.readyState = 2;
  FakeSource.last.onerror?.();
  expect(handlers.onError.mock.calls).toEqual([[true], [false]]);
});
