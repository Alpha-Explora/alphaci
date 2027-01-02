import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { adminRepository } from '../../../../../src/features/admin/data/admin-repository';
import type { AdminUserDetail } from '../../../../../src/features/admin/model/admin-types';
import { SuperAdminControl } from '../../../../../src/features/admin/user-detail/views/super-admin-control';
import { ApiError } from '../../../../../src/shared/api/request';

jest.mock('../../../../../src/features/admin/data/admin-repository', () => ({
  adminRepository: { superAdminIds: jest.fn(), setSuperAdmin: jest.fn() },
}));

const repo = adminRepository as jest.Mocked<typeof adminRepository>;
const PERSON = {
  id: 'person',
  login: 'mia',
  archivedAt: null,
} as AdminUserDetail;

let root: Root | null = null;
let container: HTMLDivElement;

async function render(detail = PERSON, isSelf = false) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () =>
    root?.render(<SuperAdminControl detail={detail} isSelf={isSelf} />),
  );
}
const press = (name: string) =>
  act(async () =>
    [...container.querySelectorAll('button')]
      .find((button) => button.textContent === name)!
      .click(),
  );

beforeEach(() => repo.superAdminIds.mockResolvedValue(['me']));

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  document.body.innerHTML = '';
  jest.resetAllMocks();
});

describe('SuperAdminControl', () => {
  it('asks before giving the role, and names who gets it', async () => {
    repo.setSuperAdmin.mockResolvedValue(undefined);
    await render();

    await press('Make super admin');
    expect(repo.setSuperAdmin).not.toHaveBeenCalled();
    expect(container.textContent).toContain('mia will be able to change');

    repo.superAdminIds.mockResolvedValue(['me', 'person']);
    await press('Yes, make super admin');

    expect(repo.setSuperAdmin).toHaveBeenCalledWith('person', true);
    expect(container.textContent).toContain('Is now a super admin.');
    expect(container.textContent).toContain('Remove super admin');
  });

  it('changes nothing when the question is cancelled', async () => {
    await render();

    await press('Make super admin');
    await press('Cancel');

    expect(repo.setSuperAdmin).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Make super admin');
  });

  it('says why the last super admin stays', async () => {
    repo.superAdminIds.mockResolvedValue(['person']);
    repo.setSuperAdmin.mockRejectedValue(
      new ApiError('refused', 400, {
        message: 'Cannot revoke the last remaining super-admin',
      }),
    );
    await render();

    await press('Remove super admin');
    await press('Yes, remove it');

    expect(container.textContent).toContain('Cannot revoke the last');
    expect(container.textContent).toContain('Remove super admin');
  });

  it('offers no button for yourself or an archived account', async () => {
    await render(PERSON, true);
    expect(container.querySelector('button')).toBeNull();
    act(() => root?.unmount());

    await render({ ...PERSON, archivedAt: '2027-01-01T00:00:00.000Z' });
    expect(container.querySelector('button')).toBeNull();
  });

  it('offers a retry when the role cannot be read', async () => {
    repo.superAdminIds.mockRejectedValueOnce(new Error('offline'));
    await render();
    expect(container.textContent).toContain('Could not check this role.');

    await press('Retry');
    expect(container.textContent).toContain('Make super admin');
  });
});
