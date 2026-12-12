import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { listLegacyHosts } from '../data/hosts-api';
import { LegacyHostsPanel } from './legacy-hosts-panel';

jest.mock('../data/hosts-api', () => ({ listLegacyHosts: jest.fn() }));

const host = {
  id: 'host-1',
  name: 'rack-a',
  tokenPrefix: 'aoh_',
  projectId: 'project-1',
  repoFullName: 'acme/api',
  environmentId: 'env-1',
  environmentSlug: 'uat',
  createdAt: '2026-01-01T00:00:00.000Z',
};

let container: HTMLDivElement;
let root: Root;

beforeAll(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
});

beforeEach(() => {
  jest.mocked(listLegacyHosts).mockReset();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

async function renderPanel() {
  await act(async () => {
    root.render(<LegacyHostsPanel workspaceId="workspace-1" />);
  });
}

it('lists legacy hosts with where they deploy and how to move them', async () => {
  jest.mocked(listLegacyHosts).mockResolvedValue([host]);

  await renderPanel();

  expect(container.querySelector('h2')?.textContent).toBe('Legacy hosts');
  const item = container.querySelector('li')?.textContent ?? '';
  expect(item).toContain('rack-a');
  expect(item).toContain('acme/api · uat');
  expect(item).toContain('aoh_');
  expect(container.textContent).toContain('assign it to the same environment');
  expect(listLegacyHosts).toHaveBeenCalledWith(
    'workspace-1',
    expect.any(AbortSignal),
  );
});

it('renders nothing when the workspace has no legacy hosts', async () => {
  jest.mocked(listLegacyHosts).mockResolvedValue([]);

  await renderPanel();

  expect(listLegacyHosts).toHaveBeenCalled();
  expect(container.innerHTML).toBe('');
});

it('shows the load error', async () => {
  jest.mocked(listLegacyHosts).mockRejectedValue(new Error('Forbidden'));

  await renderPanel();

  expect(container.querySelector('[role="alert"]')?.textContent).toBe(
    'Forbidden',
  );
});
