import type { InstanceOutage } from '@alphaci/api-contracts';

import {
  applyCheck,
  readHealth,
  upPercent,
  type CheckedState,
} from './instance-health.rules';

const NOW = new Date('2027-01-05T12:00:00.000Z');
const ago = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000);
const WORKING: CheckedState = {
  state: 'working',
  failures: 0,
  failingSince: null,
};

describe('readHealth', () => {
  const healthy = {
    status: 'ok',
    uptimeSeconds: 90,
    checks: { database: true },
    deploy: { gitCommit: 'abc123' },
  };

  it('reads a working instance', () => {
    expect(readHealth(healthy)).toEqual({
      state: 'working',
      version: 'abc123',
      uptimeSeconds: 90,
    });
  });

  it.each([
    [{ ...healthy, status: 'error' }],
    [{ ...healthy, status: 'degraded' }],
    [{ ...healthy, checks: { database: false } }],
  ])('sees a problem in %j', (body) => {
    expect(readHealth(body).state).toBe('problem');
  });

  it.each([[null], ['<html>'], [{}], [{ status: 'ok' }], [[]]])(
    'does not take %j for an AlphaCI answer',
    (body) => {
      expect(readHealth(body)).toEqual({ state: 'not_answering' });
    },
  );

  it('drops a version and an uptime it cannot trust', () => {
    expect(
      readHealth({
        ...healthy,
        uptimeSeconds: -1,
        deploy: { gitCommit: '<script>' },
      }),
    ).toMatchObject({ version: null, uptimeSeconds: null });
    expect(
      readHealth({ ...healthy, deploy: { gitCommit: 'unknown' } }),
    ).toMatchObject({ version: null });
  });
});

describe('applyCheck', () => {
  it('waits for the third failure, and counts from the first', () => {
    const first = applyCheck(WORKING, 'not_answering', ago(2));
    const second = applyCheck(first, 'not_answering', ago(1));
    expect([first.state, second.state]).toEqual(['working', 'working']);
    expect(second.openOutage).toBeNull();

    const third = applyCheck(second, 'not_answering', NOW);
    expect(third).toMatchObject({
      state: 'not_answering',
      failures: 3,
      openOutage: { state: 'not_answering', startedAt: ago(2) },
    });

    expect(applyCheck(third, 'not_answering', NOW)).toMatchObject({
      closeOutage: false,
      openOutage: null,
    });
  });

  it('forgets failures when a check works in between', () => {
    const failing = applyCheck(WORKING, 'problem', ago(2));
    expect(applyCheck(failing, 'working', ago(1))).toMatchObject({
      state: 'working',
      failures: 0,
      failingSince: null,
      closeOutage: true,
    });
  });

  it('shows the first result of a new instance at once', () => {
    expect(
      applyCheck(
        { state: 'unchecked', failures: 0, failingSince: null },
        'not_answering',
        NOW,
      ),
    ).toMatchObject({
      state: 'not_answering',
      openOutage: { startedAt: NOW },
    });
  });

  it('ends one down time and starts another when its kind changes', () => {
    expect(
      applyCheck(
        { state: 'problem', failures: 5, failingSince: ago(9) },
        'not_answering',
        NOW,
      ),
    ).toMatchObject({
      state: 'not_answering',
      closeOutage: true,
      openOutage: { state: 'not_answering', startedAt: NOW },
    });
  });
});

describe('upPercent', () => {
  const outage = (from: number, to: number | null): InstanceOutage => ({
    state: 'not_answering',
    startedAt: ago(from).toISOString(),
    endedAt: to === null ? null : ago(to).toISOString(),
  });

  it('says nothing in the first hour', () => {
    expect(upPercent([], ago(30), NOW)).toBeNull();
  });

  it('counts only the time it was watched', () => {
    expect(upPercent([], ago(600), NOW)).toBe(100);
    expect(upPercent([outage(120, 60)], ago(600), NOW)).toBe(90);
    expect(upPercent([outage(60, null)], ago(600), NOW)).toBe(90);
  });

  it('leaves out down time before the last 30 days', () => {
    const day = 24 * 60;
    expect(upPercent([outage(50 * day, 40 * day)], ago(60 * day), NOW)).toBe(
      100,
    );
    expect(upPercent([outage(50 * day, null)], ago(60 * day), NOW)).toBe(0);
  });

  it('never rounds a short down time up to 100', () => {
    expect(upPercent([outage(2, 1)], ago(30 * 24 * 60), NOW)).toBeLessThan(100);
  });
});
