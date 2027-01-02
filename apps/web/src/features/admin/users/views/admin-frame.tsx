'use client';

import './admin-frame.css';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, type ReactNode } from 'react';

import {
  isGuest,
  useAuthSession,
  useSignOutAndRedirect,
} from '@/features/auth/session';
import { useCapabilities } from '@/features/capabilities/current';
import { AppFrame, WorkspaceProvider } from '@/features/workspace/selection';
import { PipelineLoader } from '@/shared/layout/pipeline-loader';
import {
  adminTabs,
  canAccessAdmin,
  isSuperAdmin,
} from '../../model/admin-rules';

interface AdminContextValue {
  isSuperAdmin: boolean;
  currentUserId: string;
}

const AdminContext = createContext<AdminContextValue | null>(null);

export function useAdminContext(): AdminContextValue {
  const ctx = useContext(AdminContext);
  if (!ctx) {
    throw new Error('useAdminContext must be used within <AdminFrame>');
  }
  return ctx;
}

export function AdminFrame({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <WorkspaceProvider>
      <AdminRoute>{children}</AdminRoute>
    </WorkspaceProvider>
  );
}

function AdminRoute({ children }: Readonly<{ children: ReactNode }>) {
  const { status, session } = useAuthSession();
  const { signOutAndRedirect, isSigningOut } = useSignOutAndRedirect();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (status === 'signed-out' && !isSigningOut) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    }
  }, [isSigningOut, pathname, router, status]);

  if (status === 'loading' || status === 'signed-out')
    return <PipelineLoader label="Loading Admin" />;

  return (
    <AppFrame
      title="Admin"
      guest={isGuest(session)}
      session={session}
      onLogout={() => void signOutAndRedirect()}
      isLoggingOut={isSigningOut}
    >
      <div id="main-content" className="dash-page-content admin-page">
        {session && canAccessAdmin(session) ? (
          <AdminContext.Provider
            value={{
              isSuperAdmin: isSuperAdmin(session),
              currentUserId: session.user.id,
            }}
          >
            <AdminTabs pathname={pathname} />
            {children}
          </AdminContext.Provider>
        ) : (
          <NoAccess />
        )}
      </div>
    </AppFrame>
  );
}

function AdminTabs({ pathname }: Readonly<{ pathname: string }>) {
  const { isSuperAdmin } = useAdminContext();
  const { githubOrganizationsEnabled, instanceOverviewEnabled } =
    useCapabilities();
  const tabs = adminTabs({
    organizations: githubOrganizationsEnabled,
    instances: instanceOverviewEnabled && isSuperAdmin,
  });
  return (
    <nav className="admin-tabs" aria-label="Admin pages">
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          className="admin-tab"
          aria-current={tab.isActive(pathname) ? 'page' : undefined}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

function NoAccess() {
  return (
    <div className="admin-empty">
      <h2>Only admins can open this page</h2>
      <p>Ask an admin if you need something changed here.</p>
      <Link className="primary-button" href="/home">
        Go to Home
      </Link>
    </div>
  );
}
