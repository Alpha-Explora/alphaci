import { Logger } from '@nestjs/common';

import { GithubHttp } from './github-http';
import { GithubRepositoriesClient } from './github-repositories.client';

const CREATED = '2026-12-30T15:42:19Z';

const row = (name: string, size: number, pushedAt: string | null) => ({
  id: 1,
  full_name: `acme/${name}`,
  name,
  private: true,
  archived: false,
  size,
  language: null,
  default_branch: 'main',
  html_url: '',
  created_at: CREATED,
  pushed_at: pushedAt,
});

describe('GithubRepositoriesClient.listInstallationRepositories', () => {
  it('calls a repository empty only when nothing was pushed after its creation', async () => {
    const repositories = [
      row('sized', 12, CREATED),
      row('size-not-counted-yet', 0, '2026-12-30T15:42:25Z'),
      row('nothing-pushed', 0, CREATED),
      row('never-pushed', 0, null),
    ];
    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: () =>
        Promise.resolve({ total_count: repositories.length, repositories }),
      text: () => Promise.resolve(''),
    });
    const logger = new Logger('test');

    const listed = await new GithubRepositoriesClient(
      new GithubHttp(logger),
      logger,
      () => ({}) as never,
    ).listInstallationRepositories('t');

    expect(
      Object.fromEntries(
        listed.repositories.map(({ name, empty }) => [name, empty]),
      ),
    ).toEqual({
      sized: false,
      'size-not-counted-yet': false,
      'nothing-pushed': true,
      'never-pushed': true,
    });
  });
});
