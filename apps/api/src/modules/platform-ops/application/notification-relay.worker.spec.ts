import { NotificationRelayWorker } from './notification-relay.worker';

describe('fast notification delivery', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());
  const switched = (on: boolean) =>
    ({ isOn: jest.fn().mockResolvedValue(on) }) as never;
  it('drains only notifications every 5 seconds and stops on shutdown', async () => {
    const relay = {
      processNotificationEventsOnce: jest.fn().mockResolvedValue(1),
    };
    const worker = new NotificationRelayWorker(
      { isEnabled: () => true } as never,
      relay as never,
      switched(true),
    );
    worker.onModuleInit();
    await jest.advanceTimersByTimeAsync(5000);
    expect(relay.processNotificationEventsOnce).toHaveBeenCalledTimes(1);
    worker.onModuleDestroy();
    jest.advanceTimersByTime(15000);
    expect(relay.processNotificationEventsOnce).toHaveBeenCalledTimes(1);
  });
  it('leaves the database alone while notifications are off', async () => {
    const relay = { processNotificationEventsOnce: jest.fn() };
    await new NotificationRelayWorker(
      { isEnabled: () => true } as never,
      relay as never,
      switched(false),
    ).deliver();
    expect(relay.processNotificationEventsOnce).not.toHaveBeenCalled();
  });
  it('does not overlap an unfinished notification pass', async () => {
    let done!: () => void;
    const relay = {
      processNotificationEventsOnce: jest.fn(
        () =>
          new Promise<void>((resolve) => {
            done = resolve;
          }),
      ),
    };
    const worker = new NotificationRelayWorker(
      { isEnabled: () => true } as never,
      relay as never,
      switched(true),
    );
    const first = worker.deliver();
    await worker.deliver();
    await Promise.resolve();
    expect(relay.processNotificationEventsOnce).toHaveBeenCalledTimes(1);
    done();
    await first;
  });
});
