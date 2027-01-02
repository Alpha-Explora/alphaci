import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { adminRepository } from '../../../../../src/features/admin/data/admin-repository';
import type { GithubOrganization } from '../../../../../src/features/admin/model/admin-types';
import { organizationName } from '../../../../../src/features/admin/model/organization-rules';
import { AdminOrganizationsView } from '../../../../../src/features/admin/organizations';
import { ApiError } from '../../../../../src/shared/api/request';

jest.mock('../../../../../src/features/admin/data/admin-repository', () => ({
  adminRepository: {
    githubOrganizations: jest.fn(),
    addGithubOrganization: jest.fn(),
    checkGithubOrganization: jest.fn(),
    removeGithubOrganization: jest.fn(),
  },
}));

const mockCapabilities = {
  githubOrganizationsEnabled: true,
  loading: false,
  status: 'ready',
  loadCapabilities: jest.fn(),
};
jest.mock('@/features/capabilities/current', () => ({
  useCapabilities: () => mockCapabilities,
}));

const repo = adminRepository as jest.Mocked<typeof adminRepository>;
const MAIN: GithubOrganization = {
  id: 'main',
  login: 'Main-Org',
  isMain: true,
  access: 'ready',
  checkedAt: null,
  addedAt: '2027-01-03T00:00:00.000Z',
};
const CLIENT: GithubOrganization = {
  ...MAIN,
  id: 'client',
  login: 'Client-A',
  isMain: false,
  access: 'not_installed',
};

let root: Root | null = null;
let container: HTMLDivElement;

async function render() {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root?.render(<AdminOrganizationsView />));
}
const button = (name: string) =>
  [...container.querySelectorAll('button')].find(
    (item) => (item.getAttribute('aria-label') ?? item.textContent) === name,
  );

async function enter(value: string) {
  const input = container.querySelector('input')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () =>
    container
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })),
  );
}

beforeEach(() => {
  mockCapabilities.githubOrganizationsEnabled = true;
  repo.githubOrganizations.mockResolvedValue({
    items: [MAIN, CLIENT],
    installUrl: 'https://github.com/apps/alphaci/installations/new',
  });
});

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  document.body.innerHTML = '';
  jest.resetAllMocks();
});

describe('AdminOrganizationsView', () => {
  it('shows the access of each organization and protects the main one', async () => {
    await render();

    expect(container.textContent).toContain('Main-Org');
    expect(container.textContent).toContain('Connected');
    expect(container.textContent).toContain('No access');
    expect(button('Remove Main-Org')).toBeUndefined();
    expect(button('Remove Client-A')).toBeDefined();
  });

  it('adds the organization of a pasted address', async () => {
    repo.addGithubOrganization.mockResolvedValue(CLIENT);
    await render();

    await enter('https://github.com/Client-A/');

    expect(repo.addGithubOrganization).toHaveBeenCalledWith('Client-A');
    expect(container.textContent).toContain('Client-A is on the list.');
    expect(repo.githubOrganizations).toHaveBeenCalledTimes(2);
  });

  it('says why an organization was refused, and keeps what was typed', async () => {
    repo.addGithubOrganization.mockRejectedValue(
      new ApiError('AlphaCI cannot open nobody.', 422),
    );
    await render();

    await enter('nobody');

    expect(container.textContent).toContain('AlphaCI cannot open nobody.');
    expect(container.querySelector('input')?.value).toBe('nobody');
  });

  it('asks before removing', async () => {
    repo.removeGithubOrganization.mockResolvedValue(undefined);
    await render();

    await act(async () => button('Remove Client-A')?.click());
    expect(repo.removeGithubOrganization).not.toHaveBeenCalled();
    await act(async () => button('Confirm removing Client-A')?.click());

    expect(repo.removeGithubOrganization).toHaveBeenCalledWith('client');
  });

  it('asks the server for nothing while the feature is off', async () => {
    mockCapabilities.githubOrganizationsEnabled = false;
    await render();

    expect(container.textContent).toContain('turned off');
    expect(repo.githubOrganizations).not.toHaveBeenCalled();
  });
});

describe('organizationName', () => {
  it.each([
    [' Client-A ', 'Client-A'],
    ['github.com/orgs/client-a/people', 'client-a'],
    ['client a', null],
    ['-client', null],
    ['', null],
  ])('reads %j as %j', (input, expected) => {
    expect(organizationName(input)).toBe(expected);
  });
});
