import {
  CHECK_INTERVAL_MS,
  FIRST_CHECK_MS,
  ProjectDriftWorker,
} from './project-drift.worker';

describe('ProjectDriftWorker', () => {
  const drift = { checkAll: jest.fn() };
  const worker = (enabled: boolean) =>
    new ProjectDriftWorker(
      { isEnabled: () => enabled } as never,
      drift as never,
    );

  beforeEach(() => {
    jest.useFakeTimers();
    drift.checkAll.mockReset().mockResolvedValue(undefined);
  });
  afterEach(() => jest.useRealTimers());

  it('checks soon after the start, then every 6 hours, also after a failure', async () => {
    drift.checkAll.mockRejectedValueOnce(new Error('db down'));
    const running = worker(true);
    running.onModuleInit();

    await jest.advanceTimersByTimeAsync(FIRST_CHECK_MS);
    expect(drift.checkAll).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(CHECK_INTERVAL_MS);
    expect(drift.checkAll).toHaveBeenCalledTimes(2);

    running.onModuleDestroy();
    await jest.advanceTimersByTimeAsync(CHECK_INTERVAL_MS);
    expect(drift.checkAll).toHaveBeenCalledTimes(2);
  });

  it('stays idle without a database', async () => {
    worker(false).onModuleInit();

    await jest.advanceTimersByTimeAsync(CHECK_INTERVAL_MS);
    expect(drift.checkAll).not.toHaveBeenCalled();
  });
});
