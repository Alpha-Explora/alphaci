'use client';

import { AppFrame } from '@/features/workspace/selection';
import { PageActions, PageTitle } from '@/shared/layout/page-strip';
import { WelcomeModal } from './welcome-modal';
import type { useAuthSession } from '@/features/auth/session';
import { isGuest } from '@/features/auth/session';

import {
  dashboardOverviewBusy,
  dashboardWelcomeName,
  firstDashboardError,
  shouldShowWelcomeModal,
} from '../../model/home-rules';
import {
  useHomeDashboardViewModel,
  type HomeDashboardViewModel,
} from '../view-models/use-home-dashboard-view-model';
import { DashboardWorkspaceOverview } from './workspace-overview';
import { PersonaOverview } from './persona-overview';
import {
  DashboardErrorNotice,
  DashboardLoadErrors,
  GuestPreviewBanner,
} from './home-dashboard-notices';
import { RefreshButton } from './refresh-button';

export function HomeDashboardContent({
  session,
  onLogout,
  isLoggingOut,
  prefersReducedMotion,
  enabled,
  sessionError,
  logoutMessage,
}: Readonly<{
  session: ReturnType<typeof useAuthSession>['session'];
  onLogout: () => void;
  isLoggingOut: boolean;
  prefersReducedMotion: boolean | null;
  enabled: boolean;
  sessionError: string | null;
  logoutMessage: string | null;
}>) {
  const appRole = session?.appRole;
  const vm = useHomeDashboardViewModel({ enabled, appRole });

  const guest = isGuest(session);
  const layout = vm.layout;
  const welcomeDismissed = vm.welcomeDismissed;
  const handleWelcomeDismiss = vm.dismissWelcome;
  const history = vm.history.data;
  const historyLoading = vm.history.status === 'loading';
  const historyError = vm.history.error;
  const projects = vm.projects.data;
  const projectsLoading = vm.projects.status === 'loading';
  const projectsError = vm.projects.error;
  const recentRuns = vm.teamRuns;
  const runsLoading = vm.runs.status === 'loading';
  const currentGroup = vm.workspace.data.group;
  const portfolio = vm.workspace.data.portfolio;
  const assignments = vm.workspace.data.assignments;
  const workspaceOverviewLoading = vm.workspace.status === 'loading';
  const workspaceOverviewError = vm.workspace.error;
  const refreshDashboard = vm.reload;
  const loadError = firstDashboardError(
    projectsError,
    historyError,
    workspaceOverviewError,
  );
  const overviewBusy = dashboardOverviewBusy(
    projectsLoading,
    workspaceOverviewLoading,
    runsLoading,
    historyLoading,
  );

  const showWelcome = shouldShowWelcomeModal({
    signedIn: enabled,
    guest,
    welcomeDismissed,
    onboardingCompleted: session?.user.onboardingCompleted,
  });

  return (
    <AppFrame
      title="Home"
      guest={guest}
      session={session}
      onLogout={onLogout}
      isLoggingOut={isLoggingOut}
    >
      <HomeDashboardNotices
        showWelcome={showWelcome}
        guest={guest}
        displayName={dashboardWelcomeName(session)}
        onWelcomeDismiss={handleWelcomeDismiss}
        loadError={loadError}
        onRetry={refreshDashboard}
      />

      <div id="main-content" className="dash-page-content home-dash-content">
        <PageTitle>Home</PageTitle>
        {guest ? null : (
          <PageActions>
            <RefreshButton onRefresh={refreshDashboard} />
          </PageActions>
        )}
        <DashboardErrorNotice message={logoutMessage ?? sessionError} />

        {layout.persona === 'team' ? (
          <DashboardWorkspaceOverview
            group={currentGroup}
            portfolio={portfolio}
            assignments={assignments}
            projects={projects}
            runs={recentRuns}
            workflowHistoryCount={history.length}
            loading={overviewBusy}
            reduced={prefersReducedMotion}
          />
        ) : (
          <RoleHomeOverview vm={vm} reduced={prefersReducedMotion} />
        )}
      </div>
    </AppFrame>
  );
}

function RoleHomeOverview({
  vm,
  reduced,
}: Readonly<{ vm: HomeDashboardViewModel; reduced: boolean | null }>) {
  return (
    <PersonaOverview
      layout={vm.layout}
      data={vm.persona}
      states={vm.sections}
      projects={vm.projects.data}
      runs={vm.teamRuns}
      historyCount={vm.history.data.length}
      reduced={reduced}
    />
  );
}

function HomeDashboardNotices({
  showWelcome,
  guest,
  displayName,
  onWelcomeDismiss,
  loadError,
  onRetry,
}: Readonly<{
  showWelcome: boolean;
  guest: boolean;
  displayName: string;
  onWelcomeDismiss: () => void;
  loadError: string | null;
  onRetry: () => void;
}>) {
  return (
    <>
      {showWelcome ? (
        <WelcomeModal displayName={displayName} onDismiss={onWelcomeDismiss} />
      ) : null}
      {guest ? <GuestPreviewBanner /> : null}
      {!guest && loadError ? (
        <DashboardLoadErrors message={loadError} onRetry={onRetry} />
      ) : null}
    </>
  );
}
