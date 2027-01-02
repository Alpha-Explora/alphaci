import { InstanceHealthClient, publicLookup } from './instance-health.client';

describe('publicLookup', () => {
  it('refuses a name that leads to a private address', async () => {
    const error = await new Promise<Error | null>((resolve) =>
      publicLookup('localhost', { all: true }, (failure) => resolve(failure)),
    );

    expect(error?.message).toContain('not a public address');
  });
});

describe('InstanceHealthClient', () => {
  it('reports a name that does not exist as not answering', async () => {
    await expect(
      new InstanceHealthClient().read('https://alphaci.invalid'),
    ).resolves.toEqual({ state: 'not_answering' });
  });

  it('refuses a private address before it connects', async () => {
    await expect(
      new InstanceHealthClient().read('https://localhost'),
    ).rejects.toThrow('not a public address');
  });
});
