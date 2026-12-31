import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { mobileBuildsApi } from '../../../../../src/features/projects/mobile-builds/data/mobile-builds-api';
import { MobileBuildsPanel } from '../../../../../src/features/projects/mobile-builds';
import type {
  AppRole,
  MobileBuildsResponse,
} from '../../../../../src/shared/api/contracts';

jest.mock(
  '../../../../../src/features/projects/mobile-builds/data/mobile-builds-api',
  () => ({
    mobileBuildsApi: {
      list: jest.fn(),
      downloadLink: jest.fn(),
      setUp: jest.fn(),
    },
  }),
);

const api = mobileBuildsApi as jest.Mocked<typeof mobileBuildsApi>;

const READY: MobileBuildsResponse = {
  framework: 'expo',
  setup: 'ready',
  setupPullRequestNumber: null,
  canSetUp: false,
  sourceBranch: null,
  branches: [],
  apps: [],
  otherWorkflows: [],
  builds: [
    {
      branch: 'uat',
      commitSha: null,
      versionName: '1.0.0',
      versionCode: 201,
      assetId: 42,
      sizeBytes: 73 * 1_048_576,
      publishedAt: '2026-12-01T00:00:00Z',
    },
  ],
  latestRun: null,
};
const MISSING: MobileBuildsResponse = {
  ...READY,
  setup: 'missing',
  apps: [
    {
      path: 'damayan',
      framework: 'expo',
      problems: ['Commit a lockfile.'],
      settings: ['EXPO_PUBLIC_MAP_KEY'],
      securityChecked: true,
    },
    {
      path: 'hope-card',
      framework: 'react-native',
      problems: [],
      settings: [],
      securityChecked: false,
    },
  ],
  otherWorkflows: ['.github/workflows/old-mobile.yml'],
  builds: [],
  canSetUp: true,
};

let root: Root | null = null;

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  document.body.innerHTML = '';
  jest.resetAllMocks();
});

async function show({
  enabled = true,
  templateId = null,
  appRole = 'qa',
  onOpenPullRequest,
}: {
  enabled?: boolean;
  templateId?: string | null;
  appRole?: AppRole;
  onOpenPullRequest?: (pullRequestNumber: number) => void;
} = {}): Promise<HTMLElement> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(
      <MobileBuildsPanel
        projectId="p1"
        templateId={templateId}
        enabled={enabled}
        appRole={appRole}
        badges={(hasPipeline) => (hasPipeline ? null : <i>no pipeline</i>)}
        clone={<p>clone</p>}
        webOverview={<p>web overview</p>}
        onOpenPullRequest={onOpenPullRequest}
      />,
    );
  });
  return container;
}

function button(container: HTMLElement, label: string) {
  return [...container.querySelectorAll('button')].find((candidate) =>
    candidate.textContent?.startsWith(label),
  );
}

describe('MobileBuildsPanel', () => {
  it('leaves the web overview alone when the feature is off', async () => {
    const container = await show({
      enabled: false,
      templateId: 'expo-service-pipeline',
    });
    expect(container.textContent).toBe('no pipelineweb overview');
    expect(api.list).not.toHaveBeenCalled();
  });

  it('leaves the web overview alone for other apps and failed reads', async () => {
    api.list.mockResolvedValue({ ...READY, framework: null, builds: [] });
    expect((await show()).textContent).toBe('no pipelineweb overview');
    act(() => root?.unmount());

    api.list.mockRejectedValue(new Error('offline'));
    expect((await show()).textContent).toBe('no pipelineweb overview');
  });

  it('lists every environment, with Google Play not connected', async () => {
    api.list.mockResolvedValue(READY);
    const container = await show();

    const rows = [...container.querySelectorAll('li')].map(
      (row) => row.textContent ?? '',
    );
    expect(rows).toHaveLength(3);
    expect(rows[0]).toContain('UAT');
    expect(rows[0]).toContain('1.0.0 (201)');
    expect(rows[1]).toContain('No build yet');
    for (const row of rows) expect(row).toContain('Not connected');
    expect(container.textContent).toContain('clone');
    expect(container.textContent).not.toContain('web overview');
    expect(container.textContent).not.toContain('no pipeline');
  });

  it('asks for the download link of the chosen build and shows a refusal', async () => {
    api.list.mockResolvedValue(READY);
    api.downloadLink.mockRejectedValue(new Error('This build is gone.'));
    const container = await show();

    await act(async () => button(container, 'Download APK')?.click());

    expect(api.downloadLink).toHaveBeenCalledWith('p1', 42);
    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      'This build is gone.',
    );
  });

  it('lets a Developer set up builds and reloads to the pull request', async () => {
    const open = jest.fn();
    api.list.mockResolvedValueOnce(MISSING).mockResolvedValue({
      ...MISSING,
      setup: 'pull_request_open',
      setupPullRequestNumber: 12,
    });
    api.setUp.mockResolvedValue({ pullRequestNumber: 12 });
    const container = await show({
      appRole: 'member',
      onOpenPullRequest: open,
    });
    expect(container.textContent).toContain('ANDROID_APPLICATION_ID');
    expect(container.textContent).toContain('Commit a lockfile.');
    expect(container.textContent).toContain('old-mobile.yml');
    expect(container.textContent).toContain('EXPO_PUBLIC_MAP_KEY');

    const choice = container.querySelector('select')!;
    expect([...choice.options].map((option) => option.text)).toEqual([
      'damayan (Expo)',
      'hope-card (React Native)',
    ]);
    act(() => {
      choice.value = 'hope-card';
      choice.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(container.textContent).not.toContain('Commit a lockfile.');
    expect(container.textContent).toContain('could not be checked');

    await act(async () => button(container, 'Set up builds')?.click());

    expect(api.setUp).toHaveBeenCalledWith('p1', { appPath: 'hope-card' });
    expect(container.textContent).toContain('Pull request #12');
    act(() => button(container, 'Open pull request')?.click());
    expect(open).toHaveBeenCalledWith(12);
  });

  it('offers no setup to roles that cannot do it', async () => {
    api.list.mockResolvedValue({ ...MISSING, canSetUp: false });
    const container = await show();
    expect(button(container, 'Set up builds')).toBeUndefined();
  });

  it('starts from the chosen branch, and stays open on one without an app', async () => {
    const choice = { ...MISSING, branches: ['main', 'docs', 'test'] };
    api.list.mockImplementation((_id, branch = 'main') =>
      Promise.resolve(
        branch === 'docs'
          ? { ...choice, framework: null, apps: [], sourceBranch: branch }
          : { ...choice, sourceBranch: branch },
      ),
    );
    api.setUp.mockResolvedValue({ pullRequestNumber: 3 });
    const container = await show({ appRole: 'member' });
    const choose = (branch: string) =>
      act(async () => {
        const select = container.querySelector('select')!;
        select.value = branch;
        select.dispatchEvent(new Event('change', { bubbles: true }));
      });

    await choose('docs');
    expect(container.textContent).toContain('found on this branch');
    expect(button(container, 'Set up builds')).toBeUndefined();

    await choose('test');
    await act(async () => button(container, 'Set up builds')?.click());
    expect(api.setUp).toHaveBeenCalledWith('p1', {
      appPath: 'damayan',
      sourceBranch: 'test',
    });
  });

  it('tells other roles who can set it up', async () => {
    api.list.mockResolvedValue({ ...MISSING, canSetUp: false });
    const container = await show();
    expect(button(container, 'Set up builds')).toBeUndefined();
    expect(container.textContent).toContain('no pipeline');
    expect(container.textContent).toContain(
      'A Developer or admin can set it up',
    );
    expect(container.textContent).not.toContain('ANDROID_APPLICATION_ID');
  });

  it('offers a retry when a known mobile project cannot be read', async () => {
    api.list.mockRejectedValueOnce(new Error('offline'));
    api.list.mockResolvedValue(READY);
    const container = await show({ templateId: 'expo-service-pipeline' });
    expect(container.textContent).toContain('could not be loaded');

    await act(async () => button(container, 'Try again')?.click());

    expect(container.querySelectorAll('li')).toHaveLength(3);
  });
});
