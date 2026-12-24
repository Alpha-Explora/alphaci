import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { ProjectRepoPicker } from '@/features/projects/detail/views/project-repo-picker';
import type { ProjectDetailTab } from '@/features/projects/detail/model/project-detail-tab-rules';
import type { RepoSwitchOption } from '@/features/projects/detail/model/project-folder-types';
import {
  PageStripHeading,
  PageStripProvider,
} from '@/shared/layout/page-strip';

function option(overrides: Partial<RepoSwitchOption>): RepoSwitchOption {
  return {
    key: 'proj-fe',
    projectId: 'proj-fe',
    roleLabel: 'Frontend',
    label: 'shop-fe',
    current: false,
    ...overrides,
  };
}

const OPTIONS: RepoSwitchOption[] = [
  option({ current: true }),
  option({
    key: 'worker',
    projectId: null,
    roleLabel: null,
    label: 'shop-worker',
  }),
  option({
    key: 'proj-be',
    projectId: 'proj-be',
    roleLabel: 'Backend',
    label: 'shop-be',
  }),
];
const MANY = Array.from({ length: 9 }, (_, index) =>
  option({
    key: `p${String(index)}`,
    projectId: `p${String(index)}`,
    label: `service-${String(index)}`,
    current: index === 0,
  }),
);

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

function render(
  options = OPTIONS,
  currentTab: ProjectDetailTab = 'hosting',
  visibleTabs: ProjectDetailTab[] = ['overview', 'hosting'],
) {
  act(() =>
    root.render(
      <ProjectRepoPicker
        options={options}
        projectName="shop"
        currentTab={currentTab}
        visibleTabs={visibleTabs}
      />,
    ),
  );
}

const trigger = () =>
  host.querySelector<HTMLButtonElement>('.repo-picker__trigger')!;
const panel = () => host.querySelector('nav');
const links = () => [...host.querySelectorAll<HTMLAnchorElement>('nav a')];
const open = () => act(() => trigger().click());

function press(target: Element, key: string) {
  act(() => {
    target.dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
    );
  });
}

describe('ProjectRepoPicker', () => {
  it('names the repository on screen and stays closed until asked', () => {
    render();
    expect(trigger().textContent).toBe('shop-fe');
    expect(trigger().getAttribute('aria-expanded')).toBe('false');
    expect(panel()).toBeNull();
  });

  it('lists every repository by its full name, on the tab the viewer is on', () => {
    render();
    open();
    expect(panel()?.getAttribute('aria-label')).toBe('Repositories in shop');
    expect(links().map((link) => link.getAttribute('href'))).toEqual([
      '/projects/proj-fe#hosting',
      '/projects/proj-be#hosting',
    ]);
    expect(links()[1].textContent).toBe('shop-beBackend');
    expect(links()[0].getAttribute('aria-current')).toBe('page');
    expect(document.activeElement).toBe(links()[0]);
    expect(host.querySelector('[data-unlinked]')?.textContent).toContain(
      'Not linked to an AlphaCI project yet',
    );
  });

  it('opens Overview when the tab is not shown to the viewer', () => {
    render(OPTIONS, 'qa');
    open();
    expect(links()[1].getAttribute('href')).toBe('/projects/proj-be#overview');
  });

  it('moves with the arrows and closes on Escape, back on the button', () => {
    render();
    open();
    press(links()[0], 'ArrowDown');
    expect(document.activeElement).toBe(links()[1]);
    press(links()[1], 'ArrowDown');
    expect(document.activeElement).toBe(links()[0]);
    press(links()[0], 'ArrowUp');
    expect(document.activeElement).toBe(links()[1]);
    press(links()[1], 'Escape');
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(trigger());
  });

  it('closes on a click outside', () => {
    render();
    open();
    act(() => {
      document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    });
    expect(panel()).toBeNull();
  });

  it('offers a search only for a long list', () => {
    render();
    open();
    expect(host.querySelector('input')).toBeNull();
    render(MANY);
    const input = host.querySelector('input')!;
    const type = (value: string) =>
      act(() => {
        Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          'value',
        )?.set?.call(input, value);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
    type('ICE-7');
    expect(links().map((link) => link.textContent)).toEqual([
      'service-7Frontend',
    ]);
    type('nothing');
    expect(panel()?.textContent).toContain('No repository matches.');
  });

  it('sits beside the title in the top strip', () => {
    act(() =>
      root.render(
        <PageStripProvider>
          <PageStripHeading fallback="Projects" />
          <ProjectRepoPicker
            options={OPTIONS}
            projectName="shop"
            currentTab="code"
            visibleTabs={['overview', 'code']}
          />
        </PageStripProvider>,
      ),
    );
    expect(
      host.querySelector('.app-strip-heading .app-strip-switcher .repo-picker'),
    ).not.toBeNull();
  });
});
