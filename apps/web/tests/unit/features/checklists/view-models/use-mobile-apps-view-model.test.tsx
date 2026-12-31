import { act } from 'react';
import { createRoot } from 'react-dom/client';

import { qaMobileAppsRepository } from '../../../../../src/features/checklists/data/qa-mobile-apps-repository';
import {
  useMobileAppsViewModel,
  type MobileAppsViewModel,
} from '../../../../../src/features/checklists/studio/view-models/use-mobile-apps-view-model';
import type { QaMobileApp } from '../../../../../src/shared/api/contracts';

jest.mock(
  '../../../../../src/features/checklists/data/qa-mobile-apps-repository',
  () => ({
    qaMobileAppsRepository: { list: jest.fn(), downloadUrl: jest.fn() },
  }),
);

const repository = qaMobileAppsRepository as jest.Mocked<
  typeof qaMobileAppsRepository
>;

const app = (state: QaMobileApp['state']): QaMobileApp => ({
  projectId: 'app',
  repoFullName: 'acme/shop-app',
  commitSha: 'new',
  state,
  build: null,
});

let unmount: (() => void) | null = null;

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

async function mount(enabled = true) {
  const openUrl = jest.fn();
  const seen: { vm: MobileAppsViewModel | null } = { vm: null };
  function Probe() {
    seen.vm = useMobileAppsViewModel({
      deliveryProjectId: 'dp-1',
      runId: 'run-1',
      projectId: 'app',
      enabled,
      openUrl,
    });
    return null;
  }
  const root = createRoot(document.createElement('div'));
  unmount = () => act(() => root.unmount());
  act(() => root.render(<Probe />));
  await flush();
  return { vm: () => seen.vm!, openUrl };
}

beforeEach(() => jest.useFakeTimers());

afterEach(() => {
  unmount?.();
  unmount = null;
  jest.useRealTimers();
  jest.clearAllMocks();
});

it('reads the apps again while a build is running, then stops', async () => {
  repository.list.mockResolvedValueOnce({
    apps: [app('building')],
    approvalHold: 'Still building.',
  });
  repository.list.mockResolvedValue({
    apps: [app('ready')],
    approvalHold: null,
  });
  const { vm } = await mount();
  expect(repository.list).toHaveBeenCalledWith('dp-1', 'run-1');
  expect(vm().approvalHold).toBe('Still building.');

  act(() => jest.advanceTimersByTime(30_000));
  await flush();
  expect(vm().apps[0]?.state).toBe('ready');
  expect(vm().approvalHold).toBeNull();

  act(() => jest.advanceTimersByTime(90_000));
  await flush();
  expect(repository.list).toHaveBeenCalledTimes(2);
});

it('keeps the last answer when a refresh fails, and can retry a first failure', async () => {
  repository.list.mockResolvedValueOnce({
    apps: [app('building')],
    approvalHold: 'Still building.',
  });
  repository.list.mockRejectedValue(new Error('down'));
  const first = await mount();
  act(() => jest.advanceTimersByTime(30_000));
  await flush();
  expect(first.vm()).toMatchObject({
    status: 'ready',
    approvalHold: 'Still building.',
  });
  unmount?.();

  const second = await mount();
  expect(second.vm().status).toBe('error');
  repository.list.mockResolvedValue({ apps: [], approvalHold: null });
  act(() => second.vm().retry());
  await flush();
  expect(second.vm().status).toBe('ready');
});

it('opens the download address, or says why it could not', async () => {
  repository.list.mockResolvedValue({
    apps: [app('ready')],
    approvalHold: null,
  });
  const { vm, openUrl } = await mount();
  repository.downloadUrl.mockResolvedValueOnce('https://files.example/apk');
  await act(() => vm().download('app', 7));
  expect(openUrl).toHaveBeenCalledWith('https://files.example/apk');

  repository.downloadUrl.mockRejectedValueOnce(new Error('No longer there.'));
  await act(() => vm().download('app', 7));
  expect(vm().message).toBe('No longer there.');
});

it('reads nothing while mobile builds are off', async () => {
  const { vm } = await mount(false);
  expect(repository.list).not.toHaveBeenCalled();
  expect(vm().status).toBe('idle');
});
