import { act, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { useAuthSession } from '@/features/auth/session';
import type { AuthMeResponse } from '@/shared/api/contracts';

const mockGetAuthSession = jest.fn();

class MockApiError extends Error {
  constructor(public readonly status: number) {
    super(`status ${status}`);
  }
}

jest.mock('../../../../../../src/features/auth/session/data/auth-api', () => ({
  getAuthSession: (...args: unknown[]) => mockGetAuthSession(...args),
  ApiError: class extends Error {
    constructor(public readonly status: number) {
      super(`status ${status}`);
    }
  },
}));

function makeSession(appRole: 'admin' | 'lead' | 'member'): AuthMeResponse {
  return {
    authenticated: true,
    user: {
      id: 'u1',
      login: 'ada',
      onboardingCompleted: true,
      isInternal: false,
    },
    subscription: {
      plan: 'pro',
      status: 'active',
      provider: 'mock',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    platformRole: null,
    appRole,
    appRoleSource: 'github_team',
    specialAccess: [],
  };
}

interface Harness {
  latest: ReturnType<typeof useAuthSession> | null;
}

function renderHook(): {
  harness: Harness;
  root: Root;
  container: HTMLElement;
} {
  const harness: Harness = { latest: null };

  function Probe() {
    const session = useAuthSession();
    useEffect(() => {
      harness.latest = session;
    });
    return null;
  }

  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(<Probe />);
  });
  return { harness, root, container };
}

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe('useAuthSession — role refresh on focus', () => {
  beforeEach(() => {
    mockGetAuthSession.mockReset();
  });

  it('picks up a role change when the tab regains focus', async () => {
    mockGetAuthSession
      .mockResolvedValueOnce(makeSession('member'))
      .mockResolvedValueOnce(makeSession('lead'));

    const { harness, root } = renderHook();
    await flush();
    expect(harness.latest?.session?.appRole).toBe('member');

    await act(async () => {
      window.dispatchEvent(new Event('focus'));
      await Promise.resolve();
    });
    await flush();

    expect(harness.latest?.session?.appRole).toBe('lead');
    expect(harness.latest?.status).toBe('signed-in');

    act(() => root.unmount());
  });

  it('keeps the current session when the background refresh fails', async () => {
    mockGetAuthSession
      .mockResolvedValueOnce(makeSession('lead'))
      .mockRejectedValueOnce(new MockApiError(500));

    const { harness, root } = renderHook();
    await flush();
    expect(harness.latest?.session?.appRole).toBe('lead');

    await act(async () => {
      window.dispatchEvent(new Event('focus'));
      await Promise.resolve();
    });
    await flush();

    expect(harness.latest?.status).toBe('signed-in');
    expect(harness.latest?.session?.appRole).toBe('lead');
    expect(harness.latest?.error).toBeNull();

    act(() => root.unmount());
  });

  it('stops refreshing once unmounted', async () => {
    mockGetAuthSession.mockResolvedValue(makeSession('member'));

    const { root } = renderHook();
    await flush();
    const callsWhileMounted = mockGetAuthSession.mock.calls.length;

    act(() => root.unmount());

    await act(async () => {
      window.dispatchEvent(new Event('focus'));
      await Promise.resolve();
    });

    expect(mockGetAuthSession.mock.calls).toHaveLength(callsWhileMounted);
  });
});
