'use client';

import {
  isGuest,
  useAuthSession,
  useSignOutAndRedirect,
} from '@/features/auth/session';
import { AppFrame, WorkspaceProvider } from '@/features/workspace/selection';
import { PageTitle } from '@/shared/layout/page-strip';
import { PipelineLoader } from '@/shared/layout/pipeline-loader';

import { PublicGuidePage } from './public-guide-page';
import { SignedInGuide } from './signed-in-guide';

export function GuideOverviewView() {
  return (
    <WorkspaceProvider>
      <GuideRoute />
    </WorkspaceProvider>
  );
}

function GuideRoute() {
  const { status, session, error } = useAuthSession();
  const { signOutAndRedirect, isSigningOut } = useSignOutAndRedirect();

  if (status === 'loading') {
    return <PipelineLoader label="Loading Guide" />;
  }
  if (status !== 'signed-in') {
    return <PublicGuidePage error={status === 'error' ? error : null} />;
  }

  return (
    <AppFrame
      title="Guide"
      guest={isGuest(session)}
      session={session}
      onLogout={() => void signOutAndRedirect()}
      isLoggingOut={isSigningOut}
    >
      <PageTitle>Guide</PageTitle>
      <div id="main-content" className="dash-page-content">
        <SignedInGuide appRole={session?.appRole} />
      </div>
    </AppFrame>
  );
}
