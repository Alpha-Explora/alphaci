import {
  NotificationSwitchService,
  SWITCH_RECHECK_MS,
} from './notification-switch.service';

describe('NotificationSwitchService', () => {
  const stored = (enabled: boolean) => ({
    enabled,
    changedAt: '2026-12-28T00:00:00.000Z',
    changedBy: 'lloyd',
  });
  const repository = { read: jest.fn(), save: jest.fn() };
  const create = (available = true) =>
    new NotificationSwitchService(repository as never, {
      deployment: () =>
        new Set(available ? (['platform.notifications'] as const) : []),
    });

  beforeEach(() => {
    jest.useFakeTimers();
    repository.read.mockReset().mockResolvedValue(stored(true));
    repository.save
      .mockReset()
      .mockImplementation((enabled: boolean) =>
        Promise.resolve(stored(enabled)),
      );
  });
  afterEach(() => jest.useRealTimers());

  it('asks the database once, then again after 30 seconds', async () => {
    const service = create();
    await expect(service.isOn()).resolves.toBe(true);
    await service.isOn();
    expect(repository.read).toHaveBeenCalledTimes(1);

    repository.read.mockResolvedValue(stored(false));
    jest.advanceTimersByTime(SWITCH_RECHECK_MS);
    await expect(service.isOn()).resolves.toBe(false);
    expect(repository.read).toHaveBeenCalledTimes(2);
  });

  it('applies a change at once', async () => {
    const service = create();
    await service.isOn();

    await expect(
      service.set(false, { id: 'admin-1', login: 'lloyd' }),
    ).resolves.toEqual({ available: true, ...stored(false) });
    await expect(service.isOn()).resolves.toBe(false);
    expect(repository.read).toHaveBeenCalledTimes(1);
  });

  it('stays off, unread and unchangeable while the server settings turn it off', async () => {
    const service = create(false);

    await expect(service.isOn()).resolves.toBe(false);
    expect(repository.read).not.toHaveBeenCalled();
    await expect(
      service.set(true, { id: 'admin-1', login: null }),
    ).rejects.toMatchObject({
      response: { code: 'NOTIFICATIONS_OFF_ON_SERVER' },
    });
    expect(repository.save).not.toHaveBeenCalled();
    await expect(service.read()).resolves.toMatchObject({ available: false });
  });
});
