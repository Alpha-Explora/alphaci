import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';

const mockPush = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
  usePathname: () => '/home',
}));
jest.mock('../../../../../../src/features/capabilities/current', () => ({
  ...jest.requireActual('../../../../../../src/features/capabilities/current'),
  useCapabilities: () => ({
    status: 'ready',
    qaChecklistsEnabled: false,
    workspacesEnabled: true,
    notificationsEnabled: true,
  }),
}));
jest.mock('../../../../../../src/features/notifications/summary', () => ({
  useNotificationsSummaryViewModel: () => ({
    unreadCount: 14,
    alerts: [],
    dismissAlert: jest.fn(),
  }),
  QaAlertToasts: () => null,
}));
jest.mock(
  '../../../../../../src/features/workspace/selection/data/workspace-repository',
  () => ({
    getWorkspaces: jest.fn(),
    getVisibleTeams: jest.fn(),
  }),
);

jest.mock('../../../../../../src/features/groups/data/hierarchy-api', () => ({
  ...jest.requireActual(
    '../../../../../../src/features/groups/data/hierarchy-api',
  ),
  createGroup: jest.fn(),
}));

import type { AuthSession } from '../../../../../../src/features/auth/session';
import {
  PageActions,
  PageTitle,
} from '../../../../../../src/shared/layout/page-strip';
import { createGroup } from '@/features/groups/data/hierarchy-api';
import {
  getVisibleTeams,
  getWorkspaces,
} from '../../../../../../src/features/workspace/selection/data/workspace-repository';
import {
  SIDEBAR_PINNED_KEY,
  SIDEBAR_WIDTH_KEY,
} from '../../../../../../src/features/workspace/selection/model/sidebar-panel';
import {
  AppFrame,
  type AppFrameProps,
} from '../../../../../../src/features/workspace/selection/views/app-frame';
import { WorkspaceProvider } from '../../../../../../src/features/workspace/selection/views/workspace-selection-context';

const TEAMS = [
  { id: 'ws-2', name: 'Payments Squad', kind: 'team', role: 'member' },
  { id: 'ws-1', name: 'Internal Testing', kind: 'team', role: 'member' },
];

function sessionFor(appRole: string): AuthSession {
  return {
    authenticated: true,
    user: {
      id: 'u-1',
      login: 'ana',
      name: 'Ana Cruz',
      onboardingCompleted: true,
    },
    appRole,
  } as unknown as AuthSession;
}

let root: Root;
let container: HTMLDivElement;
let docked = true;

async function render(
  props: Partial<AppFrameProps> = {},
  children: ReactNode = <PageTitle>Home</PageTitle>,
) {
  await act(async () => {
    root.render(
      <WorkspaceProvider>
        <AppFrame
          title="Section"
          guest={false}
          session={sessionFor('lead')}
          onLogout={jest.fn()}
          isLoggingOut={false}
          {...props}
        >
          {children}
        </AppFrame>
      </WorkspaceProvider>,
    );
  });
}

beforeEach(() => {
  docked = true;
  window.matchMedia = jest.fn().mockImplementation(() => ({
    matches: docked,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
  }));
  jest
    .mocked(getWorkspaces)
    .mockResolvedValue({ enabled: true, items: TEAMS } as never);
  jest.mocked(getVisibleTeams).mockResolvedValue([] as never);
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  window.localStorage.clear();
});

const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
  container.querySelector<T>(selector)!;
const button = (name: string) =>
  [...document.querySelectorAll<HTMLButtonElement>('button')].find(
    (element) =>
      element.getAttribute('aria-label') === name ||
      element.textContent === name,
  );
const panelState = () => find('.app-frame').dataset.panel;
const press = (key: string, target: EventTarget = document.body, init = {}) =>
  act(() => {
    target.dispatchEvent(
      new KeyboardEvent('keydown', {
        key,
        bubbles: true,
        cancelable: true,
        ...init,
      }),
    );
  });
const squares = () =>
  [...container.querySelectorAll<HTMLButtonElement>('.team-square')].map(
    (element) => element.textContent,
  );

describe('left panel', () => {
  it('is open on a first visit and remembers being closed', async () => {
    await render();
    expect(panelState()).toBe('open');
    act(() => button('Collapse panel')!.click());
    expect(panelState()).toBe('closed');
    expect(window.localStorage.getItem(SIDEBAR_PINNED_KEY)).toBe('0');
    expect(button('Expand panel')!.getAttribute('aria-expanded')).toBe('false');
  });

  it('toggles with Ctrl+B, but leaves bold alone in a rich text field', async () => {
    await render();
    press('b', document.body, { ctrlKey: true });
    expect(panelState()).toBe('closed');

    const editor = document.createElement('div');
    Object.defineProperty(editor, 'isContentEditable', { value: true });
    container.appendChild(editor);
    press('b', editor, { ctrlKey: true });
    expect(panelState()).toBe('closed');
  });

  it('floats when there is no room: closed at first, Escape and outside clicks close it', async () => {
    docked = false;
    await render();
    expect(panelState()).toBe('closed');

    const toggle = button('Expand panel')!;
    toggle.focus();
    act(() => toggle.click());
    expect(panelState()).toBe('open');
    press('Escape');
    expect(panelState()).toBe('closed');
    expect(document.activeElement).toBe(button('Expand panel'));

    act(() => button('Open menu')!.click());
    expect(panelState()).toBe('open');
    act(() => {
      find('.app-page').dispatchEvent(
        new Event('pointerdown', { bubbles: true }),
      );
    });
    expect(panelState()).toBe('closed');
    expect(window.localStorage.getItem(SIDEBAR_PINNED_KEY)).toBeNull();
  });

  it('resizes from the keyboard, remembers the width and resets on double-click', async () => {
    await render();
    const separator = find('[role="separator"]');
    press('ArrowRight', separator);
    expect(separator.getAttribute('aria-valuenow')).toBe('158');
    expect(window.localStorage.getItem(SIDEBAR_WIDTH_KEY)).toBe('158');
    act(() => {
      separator.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    });
    expect(separator.getAttribute('aria-valuenow')).toBe('148');
  });

  it('shows who is signed in, and the unread count on Inbox', async () => {
    await render();
    expect(find('.sidebar-identity').textContent).toBe(
      'Ana Cruz·Product owner',
    );
    expect(find('.sidebar-nav-count').textContent).toBe('14');
    expect(find('a[aria-current="page"]').textContent).toBe('Home');
  });
});

describe('team column', () => {
  it('starts with the logo, linked to Home, and no wordmark', async () => {
    await render();
    const logo = find('.team-rail').firstElementChild!;
    expect(logo.getAttribute('href')).toBe('/home');
    expect(logo.querySelectorAll('svg')).toHaveLength(1);
    expect(
      find('.app-sidebar').querySelector('a[aria-label="AlphaCI home"]'),
    ).toBeNull();
  });

  it('lists the teams by name and switches on click', async () => {
    const onWorkspaceSwitch = jest.fn();
    await render({ onWorkspaceSwitch });
    expect(squares()).toEqual(['IT', 'PS']);
    act(() => button('Switch to Internal Testing')!.click());
    expect(onWorkspaceSwitch).toHaveBeenCalledWith('ws-1');
    expect(find('.team-square[aria-current="true"]').textContent).toBe('IT');
    act(() => button('Switch to Internal Testing')!.click());
    expect(onWorkspaceSwitch).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['lead', true],
    ['admin', true],
    ['member', false],
    ['qa', false],
  ])('for %s, "Add a team" is offered: %s', async (role, offered) => {
    await render({ session: sessionFor(role) });
    expect(Boolean(button('Add a team'))).toBe(offered);
  });

  it('gives an admin every team, and opens on the one the page belongs to', async () => {
    jest
      .mocked(getVisibleTeams)
      .mockResolvedValue([{ id: 'ws-9', name: 'Cosmo' }] as never);
    await render({ session: sessionFor('admin'), pageWorkspaceId: 'ws-9' });
    expect(squares()).toEqual(['C', 'IT', 'PS']);
    expect(find('.sidebar-team-name').textContent).toBe('Cosmo');
  });

  it('names the current team in the panel as plain text, with no menu', async () => {
    await render();
    expect(find('.sidebar-team-name').textContent).toBe('Payments Squad');
    expect(find('.sidebar-team').querySelector('button')).toBeNull();
  });

  it('shows a team name beside its square on hover', async () => {
    await render();
    const square = button('Switch to Internal Testing')!;
    act(() => {
      square.dispatchEvent(new Event('pointerover', { bubbles: true }));
    });
    expect(find('.team-rail-tip').textContent).toBe('Internal Testing');
    act(() => {
      square.dispatchEvent(new Event('pointerout', { bubbles: true }));
    });
    expect(find('.team-rail-tip')).toBeNull();
  });

  it('creates a team, selects it and opens its Projects page', async () => {
    jest
      .mocked(createGroup)
      .mockResolvedValue({ id: 'ws-new', name: 'Team Alpha' } as never);
    await render();
    act(() => button('Add a team')!.click());
    const name = document.querySelector<HTMLInputElement>('#group-name')!;
    act(() => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )!.set!.call(name, 'Team Alpha');
      name.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => button('Create workspace')!.click());
    expect(createGroup).toHaveBeenCalledWith({
      name: 'Team Alpha',
      description: undefined,
    });
    expect(mockPush).toHaveBeenCalledWith(
      '/workflows?group=ws-new&created=workspace',
    );
  });

  it('offers a retry when the teams cannot be read', async () => {
    jest.mocked(getWorkspaces).mockRejectedValueOnce(new Error('down'));
    await render();
    expect(find('.sidebar-team').textContent).toContain('Teams unavailable');
    await act(async () => button('Retry')!.click());
    expect(find('.sidebar-team-name').textContent).toBe('Payments Squad');
  });

  it('tells someone in no team what to do', async () => {
    jest
      .mocked(getWorkspaces)
      .mockResolvedValue({ enabled: true, items: [] } as never);
    await render({ session: sessionFor('member') });
    expect(squares()).toEqual([]);
    expect(find('.sidebar-team').textContent).toContain('No team yet');
  });

  it('is absent for a guest, who gets Log in and Sign up', async () => {
    await render({ guest: true, session: null });
    expect(find('.team-rail').textContent).toBe('');
    expect(find('.team-rail a').getAttribute('aria-label')).toBe(
      'AlphaCI home',
    );
    expect(find('.app-strip-guest').textContent).toBe('Log inSign up');
  });
});

describe('account menu', () => {
  const trigger = () => button('Account: Ana Cruz')!;

  it('opens on the avatar, moves focus to Sign out, and Escape returns it', async () => {
    const onLogout = jest.fn();
    await render({ onLogout });
    act(() => trigger().click());
    expect(find('.account-menu-panel').textContent).toBe(
      'Ana CruzProduct ownerSign out',
    );
    expect(document.activeElement).toBe(button('Sign out'));
    act(() => button('Sign out')!.click());
    expect(onLogout).toHaveBeenCalledTimes(1);
    press('Escape');
    expect(find('.account-menu-panel')).toBeNull();
    expect(document.activeElement).toBe(trigger());
  });

  it('says it is signing out', async () => {
    await render({ isLoggingOut: true });
    act(() => trigger().click());
    expect(button('Signing out…')!.disabled).toBe(true);
  });
});

describe('page strip', () => {
  it('holds the page title, its path and its actions, with one h1', async () => {
    await render(
      {},
      <>
        <PageTitle path={[{ label: 'Projects', href: '/workflows' }]}>
          storefront
        </PageTitle>
        <PageActions>
          <button type="button">Refresh</button>
        </PageActions>
        <p>body</p>
      </>,
    );
    expect(container.querySelectorAll('h1')).toHaveLength(1);
    expect(find('.app-strip h1').textContent).toBe('storefront');
    expect(find('.app-strip nav[aria-label="Breadcrumb"]').textContent).toBe(
      'Projects/',
    );
    expect(find('.app-strip-actions').textContent).toBe('Refresh');
    expect(find('.app-page-panel').textContent).toBe('body');
  });
});
