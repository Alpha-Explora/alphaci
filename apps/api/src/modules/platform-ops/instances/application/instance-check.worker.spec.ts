import type { CapabilityResolverPort } from '#kernel/composition/capability-resolver.port.js';
import type { DatabaseService } from '#kernel/db/database.service';
import {
  CHECK_INTERVAL_MS,
  InstanceCheckWorker,
} from './instance-check.worker';
import type { InstancesService } from './instances.service';

function build(keys: string[]) {
  const checkDue = jest.fn().mockResolvedValue(undefined);
  const worker = new InstanceCheckWorker(
    { isEnabled: () => true } as unknown as DatabaseService,
    { checkDue } as unknown as InstancesService,
    { deployment: () => new Set(keys) } as unknown as CapabilityResolverPort,
  );
  return { worker, checkDue };
}

describe('InstanceCheckWorker', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('checks every minute while the overview is on', async () => {
    const { worker, checkDue } = build(['platform.instances']);

    worker.onModuleInit();
    await jest.advanceTimersByTimeAsync(CHECK_INTERVAL_MS * 2);
    worker.onModuleDestroy();
    await jest.advanceTimersByTimeAsync(CHECK_INTERVAL_MS);

    expect(checkDue).toHaveBeenCalledTimes(2);
  });

  it('does nothing while the overview is off', async () => {
    const { worker, checkDue } = build([]);

    worker.onModuleInit();
    await jest.advanceTimersByTimeAsync(CHECK_INTERVAL_MS);

    expect(checkDue).not.toHaveBeenCalled();
  });

  it('never runs two rounds at once, and survives a failed one', async () => {
    const { worker, checkDue } = build([]);
    checkDue.mockRejectedValueOnce(new Error('database'));

    await Promise.all([worker.run(), worker.run()]);
    expect(checkDue).toHaveBeenCalledTimes(1);

    await worker.run();
    expect(checkDue).toHaveBeenCalledTimes(2);
  });
});
