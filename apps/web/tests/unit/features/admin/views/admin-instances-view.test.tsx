import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { instancesRepository } from '../../../../../src/features/admin/data/instances-repository';
import { AdminInstancesView } from '../../../../../src/features/admin/instances';
import type { Instance } from '../../../../../src/features/admin/model/admin-types';
import { ApiError } from '../../../../../src/shared/api/request';

jest.mock(
  '../../../../../src/features/admin/data/instances-repository',
  () => ({
    instancesRepository: {
      list: jest.fn(),
      add: jest.fn(),
      update: jest.fn(),
      check: jest.fn(),
      remove: jest.fn(),
    },
  }),
);

const mockCapabilities = {
  instanceOverviewEnabled: true,
  loading: false,
  status: 'ready',
  loadCapabilities: jest.fn(),
};
jest.mock('@/features/capabilities/current', () => ({
  useCapabilities: () => mockCapabilities,
}));
const mockAdmin = { isSuperAdmin: true, currentUserId: 'me' };
jest.mock('@/features/admin/users', () => ({
  useAdminContext: () => mockAdmin,
}));

const repo = instancesRepository as jest.Mocked<typeof instancesRepository>;
const WORKING: Instance = {
  id: 'internal',
  name: 'Internal',
  url: 'https://internal.example.com',
  state: 'working',
  checkedAt: '2027-01-05T00:00:00.000Z',
  answeredAt: '2027-01-05T00:00:00.000Z',
  runningSince: '2027-01-04T00:00:00.000Z',
  version: 'ab'.repeat(20),
  upPercent: 99.9,
  outages: [],
  addedAt: '2027-01-01T00:00:00.000Z',
};
const DOWN: Instance = {
  ...WORKING,
  id: 'client',
  name: 'Client',
  url: 'https://client.example.com',
  state: 'not_answering',
  outages: [
    {
      state: 'not_answering',
      startedAt: '2027-01-05T00:00:00.000Z',
      endedAt: null,
    },
  ],
};

let root: Root | null = null;
let container: HTMLDivElement;

async function render() {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root?.render(<AdminInstancesView />));
}
const button = (name: string) =>
  [...container.querySelectorAll('button')].find(
    (item) => (item.getAttribute('aria-label') ?? item.textContent) === name,
  );
const press = (name: string) => act(async () => button(name)!.click());

async function type(input: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

beforeEach(() => {
  mockAdmin.isSuperAdmin = true;
  mockCapabilities.instanceOverviewEnabled = true;
  repo.list.mockResolvedValue([WORKING, DOWN]);
});

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  document.body.innerHTML = '';
  jest.useRealTimers();
  jest.resetAllMocks();
});

describe('AdminInstancesView', () => {
  it('shows the instance with a problem first, and its down time', async () => {
    await render();

    const names = [...container.querySelectorAll('li h3')].map(
      (heading) => heading.firstChild?.textContent,
    );
    expect(names).toEqual(['Client', 'Internal']);
    expect(container.textContent).toContain('1 of 2 working');
    expect(container.textContent).toContain('Down 1 time in the last 90 days');
    expect(container.textContent).toContain('99.9%');
    expect(container.textContent).toContain('abababa');
  });

  it('adds an instance, and keeps what was typed when it is refused', async () => {
    repo.add.mockRejectedValueOnce(new ApiError('Not a public address.', 400));
    repo.add.mockResolvedValueOnce(WORKING);
    await render();
    const [name, url] = [
      ...container.querySelectorAll<HTMLInputElement>(
        '.admin-instances__add input',
      ),
    ];
    await type(name!, ' Internal ');
    await type(url!, 'internal.example.com');

    await press('Add');
    expect(container.textContent).toContain('Not a public address.');
    expect(url!.value).toBe('internal.example.com');

    await press('Add');
    expect(repo.add).toHaveBeenLastCalledWith({
      name: 'Internal',
      url: 'internal.example.com',
    });
    expect(url!.value).toBe('');
  });

  it('asks before removing', async () => {
    repo.remove.mockResolvedValue(undefined);
    await render();

    await press('Remove Client');
    expect(repo.remove).not.toHaveBeenCalled();
    await press('Confirm removing Client');

    expect(repo.remove).toHaveBeenCalledWith('client');
  });

  it('edits in place', async () => {
    repo.update.mockResolvedValue(DOWN);
    await render();

    await press('Edit Client');
    const name = container.querySelector<HTMLInputElement>('li input')!;
    await type(name, 'St. Peter');
    await press('Save');

    expect(repo.update).toHaveBeenCalledWith('client', {
      name: 'St. Peter',
      url: 'https://client.example.com',
    });
  });

  it('refreshes every minute, and keeps the list when that fails', async () => {
    jest.useFakeTimers();
    await render();
    repo.list.mockRejectedValueOnce(new Error('offline'));

    await act(async () => jest.advanceTimersByTimeAsync(60_000));

    expect(repo.list).toHaveBeenCalledTimes(2);
    expect(container.textContent).toContain('Could not refresh.');
    expect(container.textContent).toContain('Internal');
  });

  it.each([
    ['an Admin', () => (mockAdmin.isSuperAdmin = false), 'Only a super admin'],
    [
      'a server with it off',
      () => (mockCapabilities.instanceOverviewEnabled = false),
      'turned off',
    ],
  ])('asks for nothing with %s', async (_who, change, message) => {
    change();
    await render();

    expect(container.textContent).toContain(message);
    expect(repo.list).not.toHaveBeenCalled();
  });
});
