import { Logger, ServiceUnavailableException } from '@nestjs/common';

import { GithubHttp } from './github-http';
import { GithubReleasesClient } from './github-releases.client';

const response = (
  status: number,
  body: unknown = {},
  location: string | null = null,
) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: (name: string) => (name === 'location' ? location : null) },
  json: () => Promise.resolve(body),
  text: () => Promise.resolve(JSON.stringify(body)),
});

describe('GithubReleasesClient', () => {
  let fetchMock: jest.Mock;
  let client: GithubReleasesClient;

  beforeEach(() => {
    fetchMock = jest.fn();
    globalThis.fetch = fetchMock;
    client = new GithubReleasesClient(new GithubHttp(new Logger('test')));
  });

  it('maps releases and leaves a draft unpublished', async () => {
    fetchMock.mockResolvedValue(
      response(200, [
        {
          tag_name: 'a',
          published_at: '2026-12-01T00:00:00Z',
          assets: [{ id: 1, name: 'a.apk', size: 5 }],
        },
        { tag_name: 'b', draft: true, published_at: '2026-12-02T00:00:00Z' },
      ]),
    );

    await expect(client.listReleases('t', 'o/r')).resolves.toEqual([
      {
        tagName: 'a',
        commitSha: null,
        publishedAt: '2026-12-01T00:00:00Z',
        assets: [{ id: 1, name: 'a.apk', size: 5 }],
      },
      { tagName: 'b', commitSha: null, publishedAt: null, assets: [] },
    ]);
  });

  it('keeps the commit of a release, and not a branch name', async () => {
    const sha = 'a'.repeat(40);
    fetchMock.mockResolvedValue(
      response(200, [
        { tag_name: 'a', target_commitish: sha },
        { tag_name: 'b', target_commitish: 'main' },
      ]),
    );

    const releases = await client.listReleases('t', 'o/r');

    expect(releases.map((release) => release.commitSha)).toEqual([sha, null]);
  });

  it('has no latest release when GitHub answers 404', async () => {
    fetchMock.mockResolvedValue(response(404));
    await expect(client.getLatestRelease('t', 'o/r')).resolves.toBeNull();
  });

  it('returns the redirect address without following it', async () => {
    fetchMock.mockResolvedValue(response(302, {}, 'https://files.example/apk'));

    await expect(client.releaseAssetUrl('t', 'o/r', 9)).resolves.toBe(
      'https://files.example/apk',
    );
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({ redirect: 'manual' });
  });

  it('separates a missing file from an unexpected answer', async () => {
    fetchMock.mockResolvedValueOnce(response(404));
    await expect(client.releaseAssetUrl('t', 'o/r', 9)).resolves.toBeNull();

    fetchMock.mockResolvedValue(response(200));
    await expect(client.releaseAssetUrl('t', 'o/r', 9)).rejects.toThrow(
      ServiceUnavailableException,
    );
  });
});
