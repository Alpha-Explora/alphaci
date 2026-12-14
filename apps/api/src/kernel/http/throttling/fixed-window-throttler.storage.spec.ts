import { FixedWindowThrottlerStorage } from './fixed-window-throttler.storage';

const TTL = 60_000;
const LIMIT = 2;
const BLOCK = 60_000;

describe('FixedWindowThrottlerStorage', () => {
  let clock: number;
  const advance = (ms: number) => {
    clock += ms;
  };

  beforeEach(() => {
    clock = 1_000;
    jest.spyOn(performance, 'now').mockImplementation(() => clock);
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('blocks a key past its limit and unblocks it after the block ends', async () => {
    const storage = new FixedWindowThrottlerStorage();
    const hit = () => storage.increment('a', TTL, LIMIT, BLOCK);
    expect((await hit()).isBlocked).toBe(false);
    expect((await hit()).isBlocked).toBe(false);
    const blocked = await hit();
    expect(blocked).toMatchObject({ isBlocked: true, totalHits: 3 });
    expect(blocked.timeToBlockExpire).toBe(BLOCK / 1000);
    expect(await hit()).toMatchObject({ isBlocked: true, totalHits: 3 });
    advance(BLOCK);
    expect(await hit()).toMatchObject({ isBlocked: false, totalHits: 1 });
  });

  it('lets one key expire on time while another key stays blocked', async () => {
    const storage = new FixedWindowThrottlerStorage();
    const hit = (key: string) => storage.increment(key, TTL, LIMIT, BLOCK);
    expect(await hit('a')).toMatchObject({ totalHits: 1 });

    advance(50_000);
    await hit('b');
    await hit('b');
    expect(await hit('b')).toMatchObject({ isBlocked: true, totalHits: 3 });

    advance(11_000);
    expect(await hit('a')).toMatchObject({ totalHits: 1, isBlocked: false });
    expect(await hit('b')).toMatchObject({ isBlocked: true, totalHits: 3 });

    advance(49_000);
    expect(await hit('b')).toMatchObject({ totalHits: 1, isBlocked: false });
  });

  it('reports the seconds left in the window', async () => {
    const storage = new FixedWindowThrottlerStorage();
    expect(await storage.increment('a', TTL, LIMIT, BLOCK)).toMatchObject({
      timeToExpire: TTL / 1000,
    });
    advance(10_000);
    expect(await storage.increment('a', TTL, LIMIT, BLOCK)).toMatchObject({
      timeToExpire: 50,
    });
  });
});
