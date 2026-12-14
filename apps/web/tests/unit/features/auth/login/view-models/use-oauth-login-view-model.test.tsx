import { act, useLayoutEffect } from 'react';
import { hydrateRoot, type Root } from 'react-dom/client';

import { createGitHubLoginUrl } from '@/features/auth/session/data';
import { useOAuthLoginViewModel } from '../../../../../../src/features/auth/login/view-models/use-oauth-login-view-model';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: jest.fn() }),
  useSearchParams: () => ({
    get: (key: string) => (key === 'next' ? '/projects/active' : null),
  }),
}));

jest.mock('../../../../../../src/features/auth/session', () => ({
  useAuthSessionViewModel: jest.fn(() => ({
    status: 'loading',
    session: null,
  })),
  getAuthenticatedRedirectPath: jest.fn(),
}));
jest.mock('../../../../../../src/features/auth/session/data', () => ({
  createGitHubLoginUrl: jest.fn((returnTo: string) => returnTo),
  warmupBackend: jest.fn().mockResolvedValue(undefined),
}));

const mockCreateGitHubLoginUrl = createGitHubLoginUrl as jest.MockedFunction<
  typeof createGitHubLoginUrl
>;

let committedHrefs: string[];

function Probe() {
  const { githubLoginHref } = useOAuthLoginViewModel('login');

  useLayoutEffect(() => {
    committedHrefs.push(githubLoginHref);
  }, [githubLoginHref]);

  return <a href={githubLoginHref}>Continue with GitHub</a>;
}

describe('useOAuthLoginViewModel', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    committedHrefs = [];
    mockCreateGitHubLoginUrl.mockClear();

    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it("hydrates with the server's relative callback, then preserves the browser-origin OAuth href", async () => {
    const relativeReturnTo =
      '/auth/callback?intent=login&next=%2Fprojects%2Factive&provider=github';
    // What the server rendered: it has no browser origin, so the callback is relative.
    container.innerHTML = `<a href="${relativeReturnTo}">Continue with GitHub</a>`;
    const recoverableErrors: unknown[] = [];
    const consoleError = jest
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);

    await act(async () => {
      root = hydrateRoot(container, <Probe />, {
        onRecoverableError: (error) => recoverableErrors.push(error),
      });
    });

    expect(recoverableErrors).toEqual([]);
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
    expect(committedHrefs[0]).toBe(relativeReturnTo);
    expect(mockCreateGitHubLoginUrl.mock.calls[0]?.[0]).toBe(relativeReturnTo);
    expect(committedHrefs.at(-1)).toBe(
      `${window.location.origin}${relativeReturnTo}`,
    );
    expect(mockCreateGitHubLoginUrl.mock.calls.at(-1)?.[0]).toBe(
      `${window.location.origin}${relativeReturnTo}`,
    );
  });
});
