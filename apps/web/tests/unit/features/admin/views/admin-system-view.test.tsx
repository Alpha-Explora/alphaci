import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { adminRepository } from '../../../../../src/features/admin/data/admin-repository';
import type { NotificationSwitch } from '../../../../../src/features/admin/model/admin-types';
import { AdminSystemView } from '../../../../../src/features/admin/system';

jest.mock('../../../../../src/features/admin/data/admin-repository', () => ({
  adminRepository: {
    notificationSwitch: jest.fn(),
    setNotifications: jest.fn(),
  },
}));

const repo = adminRepository as jest.Mocked<typeof adminRepository>;
const OFF: NotificationSwitch = {
  available: true,
  enabled: false,
  changedAt: '2026-12-28T04:00:00.000Z',
  changedBy: 'lloyd',
};

let root: Root | null = null;
let container: HTMLDivElement;

async function render() {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root?.render(<AdminSystemView />));
}
const control = () =>
  container.querySelector<HTMLButtonElement>('[role="switch"]');

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  document.body.innerHTML = '';
  jest.resetAllMocks();
});

describe('AdminSystemView', () => {
  it('shows who turned notifications off, and turns them on', async () => {
    repo.notificationSwitch.mockResolvedValue(OFF);
    repo.setNotifications.mockResolvedValue({ ...OFF, enabled: true });
    await render();
    expect(control()?.getAttribute('aria-checked')).toBe('false');
    expect(container.textContent).toContain('Turned off by lloyd');

    await act(async () => control()?.click());

    expect(repo.setNotifications).toHaveBeenCalledWith(true);
    expect(control()?.getAttribute('aria-checked')).toBe('true');
  });

  it('keeps the switch where it was when the change fails', async () => {
    repo.notificationSwitch.mockResolvedValue(OFF);
    repo.setNotifications.mockRejectedValue(new Error('offline'));
    await render();

    await act(async () => control()?.click());

    expect(control()?.getAttribute('aria-checked')).toBe('false');
    expect(container.textContent).toContain('Could not change notifications.');
  });

  it('cannot be used while the server settings turn notifications off', async () => {
    repo.notificationSwitch.mockResolvedValue({
      ...OFF,
      available: false,
      enabled: true,
    });
    await render();

    expect(control()?.disabled).toBe(true);
    expect(control()?.getAttribute('aria-checked')).toBe('false');
    expect(container.textContent).toContain('The server settings');
  });

  it('offers a retry when the settings do not load', async () => {
    repo.notificationSwitch.mockRejectedValueOnce(new Error('offline'));
    repo.notificationSwitch.mockResolvedValueOnce(OFF);
    await render();
    expect(control()).toBeNull();

    await act(async () => container.querySelector('button')?.click());
    expect(control()).not.toBeNull();
  });
});
