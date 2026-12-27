'use client';

import { motion } from 'framer-motion';

import type { useAuthSession } from '@/features/auth/session';
import EnterpriseClientCompositionSettingsView from '@/features/settings/client-composition';
import type { ClientCompositionInfo } from '@/shared/api/contracts';

import { GithubIcon } from './settings-chrome';
import { SettingsUserAvatar } from './settings-user-avatar';

type SettingsSession = ReturnType<typeof useAuthSession>['session'];

function accountDisplayName(session: SettingsSession): string {
  return session?.user.name ?? session?.user.login ?? 'Your account';
}

function AccountIdentityChips({
  session,
}: Readonly<{ session: SettingsSession }>) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.6rem',
        flexWrap: 'wrap',
      }}
    >
      {session?.user.login ? (
        <span
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.3rem',
            fontSize: '0.8rem',
            color: 'var(--text-secondary)',
            fontFamily: 'ui-monospace, monospace',
          }}
        >
          <GithubIcon size={13} />@{session.user.login}
        </span>
      ) : null}
      {session?.user.email ? (
        <span
          style={{
            fontSize: '0.8rem',
            color: 'var(--text-muted)',
          }}
        >
          {session.user.email}
        </span>
      ) : null}
    </div>
  );
}

function AccountProfileHeader({
  session,
  prefersReducedMotion,
  onLogout,
  isLoggingOut,
}: Readonly<{
  session: SettingsSession;
  prefersReducedMotion: boolean | null;
  onLogout: () => void;
  isLoggingOut: boolean;
}>) {
  const motionProps = prefersReducedMotion ? undefined : { opacity: 0, y: 14 };
  return (
    <motion.div
      className="settings-profile-header"
      initial={motionProps}
      animate={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.25, 0, 0, 1] }}
      style={{
        position: 'relative',
        borderRadius: '1rem',
        overflow: 'hidden',
        padding: 'clamp(1.25rem, 3vw, 1.75rem)',
      }}
    >
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 2,
          background:
            'linear-gradient(90deg, var(--brand), var(--accent-violet))',
        }}
      />

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '1.25rem',
          flexWrap: 'wrap',
        }}
      >
        <div
          style={{
            position: 'relative',
            borderRadius: '50%',
            padding: '2.5px',
            background:
              'linear-gradient(135deg, var(--brand), var(--accent-violet))',
            flexShrink: 0,
          }}
        >
          <SettingsUserAvatar session={session} size={64} fontSize="1.5rem" />
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          <h2
            style={{
              fontSize: 'clamp(1.2rem, 2.5vw, 1.6rem)',
              fontWeight: 800,
              margin: '0 0 0.2rem',
              letterSpacing: '-0.02em',
            }}
          >
            {accountDisplayName(session)}
          </h2>
          <AccountIdentityChips session={session} />
        </div>
        <button
          type="button"
          className="ghost-button settings-sign-out"
          disabled={isLoggingOut}
          onClick={onLogout}
        >
          {isLoggingOut ? 'Signing out…' : 'Sign out'}
        </button>
      </div>
    </motion.div>
  );
}

export function SettingsAccountSection({
  session,
  prefersReducedMotion,
  onLogout,
  isLoggingOut,
  logoutMessage,
  clientComposition,
}: Readonly<{
  session: SettingsSession;
  prefersReducedMotion: boolean | null;
  onLogout: () => void;
  isLoggingOut: boolean;
  logoutMessage: string | null;
  clientComposition: ClientCompositionInfo | null;
}>) {
  return (
    <>
      <AccountProfileHeader
        session={session}
        prefersReducedMotion={prefersReducedMotion}
        onLogout={onLogout}
        isLoggingOut={isLoggingOut}
      />
      {logoutMessage ? <p className="error-text">{logoutMessage}</p> : null}
      {clientComposition ? (
        <EnterpriseClientCompositionSettingsView
          composition={clientComposition}
        />
      ) : null}
    </>
  );
}
