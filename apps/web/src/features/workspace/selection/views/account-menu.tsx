'use client';

import Image from 'next/image';
import { useEffect, useId, useRef, useState } from 'react';

import type { AuthSession } from '@/features/auth/session';
import { useDismiss } from '@/shared/browser/use-dismiss';

import {
  APP_ROLE_BADGE_LABELS,
  navAvatarInitial,
  sessionAppRole,
} from '../model/workspace-types';
import { SignOutIcon } from './nav-icons';

function Avatar({ session }: Readonly<{ session: AuthSession | null }>) {
  if (!session?.user.avatarUrl) {
    return (
      <span className="account-avatar account-avatar--initial">
        {navAvatarInitial(session)}
      </span>
    );
  }
  return (
    <Image
      src={session.user.avatarUrl}
      alt=""
      width={26}
      height={26}
      className="account-avatar"
      unoptimized
    />
  );
}

export function AccountMenu({
  session,
  onLogout,
  isLoggingOut,
}: Readonly<{
  session: AuthSession | null;
  onLogout: () => void;
  isLoggingOut: boolean;
}>) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const signOut = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const login = session?.user.login ?? 'user';

  useEffect(() => {
    if (open) signOut.current?.focus();
  }, [open]);

  useDismiss(open, root, (reason) => {
    setOpen(false);
    if (reason === 'escape') trigger.current?.focus();
  });

  return (
    <div
      className="account-menu"
      ref={root}
      onBlur={(event) => {
        const next = event.relatedTarget;
        if (next && !event.currentTarget.contains(next)) setOpen(false);
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="account-menu-trigger"
        aria-label={`Account: ${login}`}
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        title={login}
        onClick={() => setOpen(!open)}
      >
        <Avatar session={session} />
      </button>
      {open ? (
        <div className="account-menu-panel" id={menuId}>
          <p className="account-menu-name">{session?.user.name ?? login}</p>
          <p className="account-menu-role">
            {APP_ROLE_BADGE_LABELS[sessionAppRole(session)]}
          </p>
          <button
            ref={signOut}
            type="button"
            className="account-menu-signout"
            onClick={onLogout}
            disabled={isLoggingOut}
          >
            {isLoggingOut ? (
              <span className="account-menu-spinner" aria-hidden="true" />
            ) : (
              <SignOutIcon size={15} />
            )}
            {isLoggingOut ? 'Signing out…' : 'Sign out'}
          </button>
        </div>
      ) : null}
    </div>
  );
}
