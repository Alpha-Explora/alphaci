'use client';

import Link from 'next/link';
import {
  useRef,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react';

import type { AuthSession } from '@/features/auth/session';
import { QaAlertToasts } from '@/features/notifications/summary';
import { InstanceLabel } from '@/shared/layout/instance-label';
import {
  PageStripActions,
  PageStripHeading,
  PageStripProvider,
} from '@/shared/layout/page-strip';

import {
  isPlatformAdminUser,
  selectableWorkspaces,
  sessionAppRole,
} from '../model/workspace-types';
import {
  useAppNavViewModel,
  type AppNavViewModel,
} from '../view-models/use-app-nav-view-model';
import {
  useSidebarPanel,
  type SidebarPanel,
} from '../view-models/use-sidebar-panel';
import { AppSidebar } from './app-sidebar';
import { MenuIcon } from './nav-icons';
import { TeamName } from './team-name';
import { RailBrand, TeamRail } from './team-rail';
import { useWorkspaceSelection } from './workspace-selection-context';

interface FrameAccount {
  guest: boolean;
  session: AuthSession | null;
  onLogout: () => void;
  isLoggingOut: boolean;
  onWorkspaceSwitch?: (workspaceId: string) => void;
}

export interface AppFrameProps extends FrameAccount {
  title: string;
  pageWorkspaceId?: string | null;
  contentId?: string;
  className?: string;
  children: ReactNode;
}

function AppStrip({
  title,
  guest,
  panel,
}: Readonly<{ title: string; guest: boolean; panel: SidebarPanel }>) {
  return (
    <div className="app-strip">
      <button
        type="button"
        className="app-strip-menu"
        aria-label="Open menu"
        aria-expanded={panel.open}
        onClick={panel.toggle}
      >
        <MenuIcon size={18} />
      </button>
      <PageStripHeading fallback={title} />
      <PageStripActions />
      {guest ? (
        <div className="app-strip-guest">
          <Link className="ghost-button" href="/login">
            Log in
          </Link>
          <Link className="primary-button" href="/signup">
            Sign up
          </Link>
        </div>
      ) : (
        <InstanceLabel />
      )}
    </div>
  );
}

function FrameNavigation({
  navigation,
  panel,
  nav,
  isPlatformAdmin,
  account,
}: Readonly<{
  navigation: RefObject<HTMLDivElement | null>;
  panel: SidebarPanel;
  nav: AppNavViewModel;
  isPlatformAdmin: boolean;
  account: FrameAccount;
}>) {
  const { guest, session, onLogout, isLoggingOut, onWorkspaceSwitch } = account;
  const { selectedWorkspace } = useWorkspaceSelection();
  const { workspaces, otherTeams, status, loadWorkspaces } = nav.workspaces;
  const appRole = sessionAppRole(session);
  const teams = selectableWorkspaces(workspaces, otherTeams);
  const reload = () => void loadWorkspaces();

  return (
    <div className="app-frame-nav" ref={navigation}>
      <div className="team-rail">
        <RailBrand onNavigate={panel.closeFloating} />
        {guest ? null : (
          <TeamRail
            teams={teams}
            session={session}
            onLogout={onLogout}
            isLoggingOut={isLoggingOut}
            onSwitch={(workspaceId) => {
              panel.closeFloating();
              onWorkspaceSwitch?.(workspaceId);
            }}
            onWorkspaceCreated={reload}
          />
        )}
      </div>
      <AppSidebar
        panel={panel}
        pathname={nav.pathname}
        guest={guest}
        name={session?.user.name ?? session?.user.login ?? 'user'}
        appRole={appRole}
        mainItems={nav.mainItems}
        isPlatformAdmin={isPlatformAdmin}
        unreadCount={nav.notifications.unreadCount}
        teamName={
          <TeamName
            name={selectedWorkspace?.name ?? null}
            teamCount={teams.length}
            workspaces={workspaces}
            appRole={appRole}
            status={status}
            onRetry={reload}
          />
        }
      />
    </div>
  );
}

function signedInUserId(
  session: AuthSession | null,
  isLoggingOut: boolean,
): string | null {
  return !isLoggingOut && session?.authenticated ? session.user.id : null;
}

export function AppFrame({
  title,
  pageWorkspaceId,
  contentId = 'main-content',
  className = '',
  children,
  ...account
}: Readonly<AppFrameProps>) {
  const { guest, session, isLoggingOut } = account;
  const navigation = useRef<HTMLDivElement>(null);
  const panel = useSidebarPanel(navigation);
  const isPlatformAdmin = isPlatformAdminUser(guest, session);
  const nav = useAppNavViewModel({
    guest,
    userId: signedInUserId(session, isLoggingOut),
    isPlatformAdmin,
    appRole: session?.appRole ?? null,
    pageWorkspaceId,
  });

  return (
    <PageStripProvider>
      <div
        className="app-frame"
        data-panel={panel.open ? 'open' : 'closed'}
        style={{ '--sidebar-open': `${panel.width}px` } as CSSProperties}
      >
        <a href={`#${contentId}`} className="skip-link">
          Skip to main content
        </a>
        <FrameNavigation
          navigation={navigation}
          panel={panel}
          nav={nav}
          isPlatformAdmin={isPlatformAdmin}
          account={account}
        />
        <main className="app-page" suppressHydrationWarning>
          <AppStrip title={title} guest={guest} panel={panel} />
          <div className={`dash-shell app-page-panel ${className}`.trim()}>
            {children}
          </div>
        </main>
        <QaAlertToasts
          alerts={nav.notifications.alerts}
          onDismiss={nav.notifications.dismissAlert}
          onOpen={nav.notifications.openAlert}
        />
      </div>
    </PageStripProvider>
  );
}
