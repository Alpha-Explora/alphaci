'use client';

import './team-pages.css';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState, type ReactNode } from 'react';

import { FlowBackground } from '@/shared/layout/flow-background';
import { PipelineLoader } from '@/shared/layout/pipeline-loader';
import {
  AppNav,
  WorkspaceProvider,
  canCreateWorkspace,
  useWorkspaceSelection,
} from '@/features/workspace/selection';
import {
  isGuest,
  useAuthSession,
  type AuthSession,
} from '@/features/auth/session';

import {
  parseTeamsDeepLink,
  type TeamsDeepLink,
} from '../../model/teams-rules';
import type { Team } from '../../model/teams-types';
import {
  useSelectedTeamViewModel,
  type SelectedTeamViewModel,
} from '../view-models/use-selected-team-view-model';
import { TeamsEmptyState } from './teams-empty-state';

export interface TeamPageContext {
  session: AuthSession | null;
  team: Team;
  vm: SelectedTeamViewModel;
  deepLink: TeamsDeepLink;
}

export interface TeamPageHeading {
  title: (team: Team | null) => string;
}

export interface TeamPageShellProps {
  loadingLabel: string;
  path: string;
  heading: TeamPageHeading;
  loadProjects?: boolean;
  redirect?: (deepLink: TeamsDeepLink) => string | null;
  children: (context: TeamPageContext) => ReactNode;
}

export function TeamPageShell(props: Readonly<TeamPageShellProps>) {
  return (
    <Suspense fallback={<PipelineLoader label={props.loadingLabel} />}>
      <TeamPageRoute {...props} />
    </Suspense>
  );
}

function TeamPageRoute({
  loadingLabel,
  path,
  heading,
  loadProjects,
  redirect,
  children,
}: Readonly<TeamPageShellProps>) {
  const router = useRouter();
  const search = useSearchParams();
  const {
    status,
    session,
    error: sessionError,
    refresh,
    signOut,
    isSigningOut,
  } = useAuthSession();
  const [deepLink] = useState(() =>
    parseTeamsDeepLink(search?.toString() ?? ''),
  );
  const [redirectTo] = useState(() => redirect?.(deepLink) ?? null);
  const loginHref = `/login?next=${path}`;

  useEffect(() => {
    if (redirectTo) router.replace(redirectTo);
  }, [redirectTo, router]);

  useEffect(() => {
    if (status === 'signed-out' && !redirectTo) router.replace(loginHref);
  }, [loginHref, redirectTo, router, status]);

  async function handleLogout() {
    await signOut();
    router.push('/');
  }

  if (redirectTo || status === 'loading')
    return <PipelineLoader label={loadingLabel} />;

  if (status === 'error') {
    return (
      <main className="dash-shell">
        <FlowBackground />
        <div className="state-body">
          <div className="state-card">
            <h1>Session verification failed</h1>
            <p>
              We could not verify your session. Please retry or sign in again.
            </p>
            {sessionError ? (
              <p className="error-text" style={{ fontSize: '0.82rem' }}>
                {sessionError}
              </p>
            ) : null}
            <div className="hero-actions">
              <button
                className="primary-button"
                type="button"
                onClick={() => void refresh()}
              >
                Retry
              </button>
              <Link className="ghost-button" href={loginHref}>
                Go to login
              </Link>
            </div>
          </div>
        </div>
      </main>
    );
  }

  if (status === 'signed-out') return null;

  return (
    <WorkspaceProvider initialWorkspaceId={deepLink.workspaceId}>
      <TeamPageContent
        deepLink={deepLink}
        session={session}
        heading={heading}
        loadProjects={loadProjects}
        onLogout={() => void handleLogout()}
        isLoggingOut={isSigningOut}
        enabled={status === 'signed-in'}
      >
        {children}
      </TeamPageContent>
    </WorkspaceProvider>
  );
}

function TeamPageContent({
  deepLink,
  session,
  heading,
  loadProjects,
  onLogout,
  isLoggingOut,
  enabled,
  children,
}: Readonly<{
  deepLink: TeamsDeepLink;
  session: AuthSession | null;
  heading: TeamPageHeading;
  loadProjects?: boolean;
  onLogout: () => void;
  isLoggingOut: boolean;
  enabled: boolean;
  children: (context: TeamPageContext) => ReactNode;
}>) {
  const guest = isGuest(session);
  const vm = useSelectedTeamViewModel({ guest, enabled, loadProjects });
  const { setSelectedWorkspaceId } = useWorkspaceSelection();

  let body: ReactNode;
  if (vm.status === 'loading') {
    body = (
      <div
        className="skeleton-card glass-panel"
        style={{ minHeight: '18rem', animation: 'state-pulse 1.5s infinite' }}
      />
    );
  } else if (vm.team) {
    body = children({ team: vm.team, vm, deepLink, session });
  } else {
    body = (
      <TeamsEmptyState
        canCreate={canCreateWorkspace(session?.appRole)}
        onCreated={(workspaceId) => {
          setSelectedWorkspaceId(workspaceId);
          vm.reload();
        }}
      />
    );
  }

  return (
    <main className="dash-shell" suppressHydrationWarning>
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <FlowBackground />

      <AppNav
        guest={guest}
        session={session}
        onLogout={onLogout}
        isLoggingOut={isLoggingOut}
      />

      <div id="main-content" className="dash-page-content">
        <h1 className="sr-only" data-testid="team-page-title">
          {heading.title(vm.team)}
        </h1>

        {vm.error ? (
          <p className="error-text" style={{ marginTop: 0 }}>
            {vm.error}
          </p>
        ) : null}

        {body}
      </div>
    </main>
  );
}
