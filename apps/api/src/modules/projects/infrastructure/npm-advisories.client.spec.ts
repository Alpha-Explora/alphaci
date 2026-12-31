import { Logger } from '@nestjs/common';

import { NpmAdvisoriesClient } from './npm-advisories.client';

describe('NpmAdvisoriesClient', () => {
  const client = new NpmAdvisoriesClient();
  const answer = (value: unknown, ok = true) => {
    globalThis.fetch = jest.fn().mockResolvedValue({
      ok,
      status: ok ? 200 : 503,
      json: () => Promise.resolve(value),
    });
  };

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  it('names packages with high or critical issues only', async () => {
    answer({
      tar: [{ severity: 'low' }, { severity: 'high' }],
      axios: [{ severity: 'critical' }],
      ms: [{ severity: 'moderate' }],
    });
    await expect(client.blockingPackages({ tar: ['1'] })).resolves.toEqual([
      'axios',
      'tar',
    ]);
  });

  it('says it does not know when npm cannot be asked', async () => {
    answer({}, false);
    await expect(client.blockingPackages({})).resolves.toBeNull();
    answer('unexpected');
    await expect(client.blockingPackages({})).resolves.toBeNull();
    globalThis.fetch = jest.fn().mockRejectedValue(new Error('timeout'));
    await expect(client.blockingPackages({})).resolves.toBeNull();
  });
});
