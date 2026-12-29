import type { MessageEvent } from '@nestjs/common';
import { NEVER, Subject } from 'rxjs';
import {
  NOTHING_HELD,
  NotificationStreamService,
  REPLACED_STREAM_RETRY_MS,
} from './notification-stream.service';
import type { NotificationsService } from './notifications.service';

describe('recipient notification streams', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());
  const flush = async () => {
    await Promise.resolve();
    await Promise.resolve();
  };

  const listAt = (marker: string) =>
    jest.fn(async (_userId: string, seen: string | null) =>
      seen === marker
        ? null
        : {
            marker,
            notifications: { enabled: true, items: [], unreadCount: 1 },
          },
    );
  const hubWith = (changeSince: jest.Mock) =>
    new NotificationStreamService({
      changeSince,
    } as unknown as NotificationsService);

  it('sends nothing to a page that reconnects with the current list', async () => {
    const changeSince = listAt('3|1|noon');
    const receive = jest.fn();
    const beat = new Subject<MessageEvent>();
    const page = hubWith(changeSince)
      .open('recipient', beat, '3|1|noon')
      .subscribe(receive);
    jest.advanceTimersByTime(0);
    await flush();
    expect(changeSince.mock.calls).toEqual([['recipient', '3|1|noon']]);
    expect(receive).not.toHaveBeenCalled();
    beat.next({ type: 'heartbeat', data: {} });
    expect(receive).toHaveBeenLastCalledWith({
      type: 'heartbeat',
      data: {},
      id: '3|1|noon',
    });
    page.unsubscribe();
  });

  it('sends the list to a page that reconnects with an older one', async () => {
    const beat = new Subject<MessageEvent>();
    const receive = jest.fn();
    const page = hubWith(listAt('4|1|one'))
      .open('recipient', beat)
      .subscribe(receive);
    beat.next({ type: 'heartbeat', data: {} });
    expect(receive.mock.calls[0]?.[0].id).toBe(NOTHING_HELD);
    page.unsubscribe();
    receive.mockClear();
    const older = hubWith(listAt('4|1|one'))
      .open('recipient', NEVER, '3|1|noon')
      .subscribe(receive);
    jest.advanceTimersByTime(0);
    await flush();
    expect(receive).toHaveBeenCalledTimes(1);
    expect(receive.mock.calls[0]?.[0]).toMatchObject({
      id: '4|1|one',
      data: { kind: 'snapshot' },
    });
    older.unsubscribe();
  });

  it('gives a new tab the list at once, and not the tab that holds it', async () => {
    const hub = hubWith(listAt('3|1|noon'));
    const reconnected = jest.fn();
    const opened = jest.fn();
    const later = jest.fn();
    const pages = [
      hub.open('recipient', NEVER, '3|1|noon').subscribe(reconnected),
    ];
    jest.advanceTimersByTime(0);
    await flush();
    pages.push(hub.open('recipient').subscribe(opened));
    await flush();
    pages.push(hub.open('recipient', NEVER, '3|1|noon').subscribe(later));
    expect(opened).toHaveBeenCalledTimes(1);
    expect(reconnected).not.toHaveBeenCalled();
    expect(later).not.toHaveBeenCalled();
    pages.forEach((page) => page.unsubscribe());
  });

  it('completes active streams and releases polling timers during shutdown', () => {
    const hub = new NotificationStreamService({
      changeSince: jest.fn().mockResolvedValue(null),
    } as unknown as NotificationsService);
    const complete = jest.fn();
    hub.open('recipient').subscribe({ complete });
    hub.onModuleDestroy();
    expect(complete).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('shares checks for two tabs, every 5 seconds, and sends only what changed', async () => {
    const changed = (marker: string, unreadCount: number) => ({
      marker,
      notifications: { enabled: true, items: [], unreadCount },
    });
    const changeSince = jest.fn().mockResolvedValue(changed('one', 1));
    const hub = new NotificationStreamService({
      changeSince,
    } as unknown as NotificationsService);
    const first = jest.fn();
    const second = jest.fn();
    const a = hub.open('recipient').subscribe(first);
    const b = hub.open('recipient').subscribe(second);
    jest.advanceTimersByTime(0);
    await flush();
    expect(changeSince.mock.calls).toEqual([['recipient', null]]);
    expect(first.mock.calls[0]?.[0].data.userId).toBe('recipient');
    expect(second).toHaveBeenCalledTimes(1);
    changeSince.mockResolvedValue(null);
    jest.advanceTimersByTime(4999);
    expect(changeSince).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(1);
    await flush();
    expect(changeSince).toHaveBeenLastCalledWith('recipient', 'one');
    expect(first).toHaveBeenCalledTimes(1);
    changeSince.mockResolvedValue(changed('two', 0));
    jest.advanceTimersByTime(5000);
    await flush();
    expect(first).toHaveBeenCalledTimes(2);
    a.unsubscribe();
    b.unsubscribe();
    const calls = changeSince.mock.calls.length;
    jest.advanceTimersByTime(20000);
    await flush();
    expect(changeSince).toHaveBeenCalledTimes(calls);
  });

  it('keeps independent recipient readers, and a sixth stream closes the oldest', async () => {
    const changeSince = jest.fn().mockImplementation(async (id: string) => ({
      marker: id,
      notifications: {
        enabled: true,
        unreadCount: id === 'a' ? 1 : 9,
        items: [],
      },
    }));
    const hub = new NotificationStreamService({
      changeSince,
    } as unknown as NotificationsService);
    const receiveA = jest.fn();
    const receiveB = jest.fn();
    const closeOldest = jest.fn();
    const subscriptions = [
      hub.open('a', NEVER).subscribe({ next: receiveA, complete: closeOldest }),
      hub.open('b').subscribe(receiveB),
    ];
    for (let i = 0; i < 4; i++) subscriptions.push(hub.open('a').subscribe());
    jest.advanceTimersByTime(0);
    await flush();
    expect(closeOldest).not.toHaveBeenCalled();
    const sixth = jest.fn();
    subscriptions.push(hub.open('a').subscribe(sixth));
    expect(closeOldest).toHaveBeenCalledTimes(1);
    expect(receiveA).toHaveBeenLastCalledWith({
      type: 'replaced',
      data: {},
      id: 'a',
      retry: REPLACED_STREAM_RETRY_MS,
    });
    expect(sixth.mock.calls[0]?.[0].data.notifications.unreadCount).toBe(1);
    expect(receiveA.mock.calls[0]?.[0].data.notifications.unreadCount).toBe(1);
    expect(receiveB.mock.calls[0]?.[0].data.notifications.unreadCount).toBe(9);
    subscriptions.forEach((subscription) => subscription.unsubscribe());
  });
});
