'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { useReducedMotion } from 'framer-motion';

import { FlowBackground } from '@/shared/layout/flow-background';
import { PipelineLoader } from '@/shared/layout/pipeline-loader';
import { WorkspaceProvider } from '@/features/workspace/selection';
import { useAuthSession } from '@/features/auth/session';
import { refreshNames } from '@/features/people/names';

import { settingsSectionFromSearch } from '../../model/settings-rules';
import { SettingsContent } from './settings-content';

export function SettingsView() {
  return (
    <Suspense fallback={<PipelineLoader label="Loading settings" />}>
      <SettingsRoute />
    </Suspense>
  );
}

function SettingsRoute() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [link] = useState(() => ({
    section: settingsSectionFromSearch(searchParams.toString()),
    workspaceId: searchParams.get('workspace') || null,
  }));
  const { status, session, error, refresh, signOut, isSigningOut, updateName } =
    useAuthSession();
  const prefersReducedMotion = useReducedMotion();
  const [logoutMessage, setLogoutMessage] = useState<string | null>(null);
  const [isCompactLayout, setIsCompactLayout] = useState(false);

  useEffect(() => {
    if (status === 'signed-out') router.push('/login?next=/settings');
  }, [status, router]);

  useEffect(() => {
    const media = window.matchMedia('(max-width: 720px)');
    const updateLayout = () => setIsCompactLayout(media.matches);
    updateLayout();
    media.addEventListener('change', updateLayout);
    return () => media.removeEventListener('change', updateLayout);
  }, []);

  async function handleLogout() {
    setLogoutMessage(null);
    try {
      await signOut();
      router.push('/');
    } catch {
      setLogoutMessage('Sign out failed. Please retry, or use the Home link.');
    }
  }

  async function handleSaveName(name: string | null) {
    const problem = await updateName(name);
    if (!problem) void refreshNames();
    return problem;
  }

  if (status === 'loading') {
    return <PipelineLoader label="Loading settings" />;
  }

  if (status === 'error') {
    return (
      <main className="flow-shell page-shell">
        <FlowBackground />
        <div className="state-body">
          <div className="state-card">
            <div
              className="state-icon"
              style={{
                background:
                  'color-mix(in srgb, var(--tint-danger-vivid) 8%, transparent)',
                border:
                  '1px solid color-mix(in srgb, var(--tint-danger-vivid) 20%, transparent)',
              }}
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="var(--danger)"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="10" />
                <line x1="15" y1="9" x2="9" y2="15" />
                <line x1="9" y1="9" x2="15" y2="15" />
              </svg>
            </div>
            <h1>Session verification failed</h1>
            <p>
              We could not verify your session. Please retry or sign in again.
            </p>
            {error ? (
              <p className="error-text" style={{ fontSize: '0.82rem' }}>
                {error}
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
              <Link className="ghost-button" href="/login?next=/settings">
                Go to login
              </Link>
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <WorkspaceProvider initialWorkspaceId={link.workspaceId}>
      <SettingsContent
        initialSection={link.section}
        session={session}
        onLogout={() => void handleLogout()}
        isLoggingOut={isSigningOut}
        logoutMessage={logoutMessage}
        prefersReducedMotion={prefersReducedMotion}
        isCompactLayout={isCompactLayout}
        onDeleted={() => router.push('/')}
        onSaveName={handleSaveName}
      />
    </WorkspaceProvider>
  );
}
